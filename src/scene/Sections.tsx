import { useMemo } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { BOUNDS, E0, N0, elevation, fmt, niceStep, pathLength, sectionPath, toX, toZ, walk, type P2, type SectionId } from '../geo'
import { useStore } from '../store'
import { Label } from './Labels'
import { onSection } from './DataLayers'

const SURFACE = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
const hit = new THREE.Vector3()
export function onSurface(ray: THREE.Ray): P2 | null {
  const r = ray.intersectPlane(SURFACE, hit)
  if (!r) return null
  const c = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
  return [c(r.x + E0, BOUNDS.e0, BOUNDS.e1), c(N0 - r.z, BOUNDS.n0, BOUNDS.n1)]
}

/** A vertical curtain under the path whose top follows the ground. */
export function useCurtain(path: P2[], depth: number) {
  const t = useStore(s => s.terrain)
  const geo = useMemo(() => {
    const n = 300, pts = walk(path, n)
    const pos = new Float32Array((n + 1) * 6), uv = new Float32Array((n + 1) * 4), idx: number[] = []
    pts.forEach(({ p, d }, i) => {
      const x = toX(p[0]), z = toZ(p[1]), y = t ? elevation(t, p[0], p[1]) : 0
      pos.set([x, y, z, x, -depth, z], i * 6); uv.set([d, y, d, -depth], i * 4)
      if (i) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx)
    return g
  }, [JSON.stringify(path), depth, t])
  return geo
}

const gridFrag = /* glsl */`
uniform vec3 uCol; uniform vec2 uStep; varying vec2 vUv;
float line(float v, float s){ float f = abs(fract(v / s + .5) - .5) * s; return 1. - smoothstep(0., 1.3, f / fwidth(v)); }
void main(){ float g = max(line(vUv.x, uStep.x), line(vUv.y, uStep.y)); gl_FragColor = vec4(uCol, .07 + g * .2); }`

function Grid({ geo, step }: { geo: THREE.BufferGeometry; step: [number, number] }) {
  const theme = useStore(s => s.theme)
  const mat = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Vector3() }, uStep: { value: new THREE.Vector2() } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }', fragmentShader: gridFrag,
  }), [])
  mat.uniforms.uCol.value.setScalar(theme === 'dark' ? 0.85 : 0.2); mat.uniforms.uStep.value.set(...step)
  return <mesh geometry={geo} material={mat} renderOrder={30} raycast={() => null} />
}

function Outline({ path, depth }: { path: P2[]; depth: number }) {
  const t = useStore(s => s.terrain), theme = useStore(s => s.theme)
  const geo = useMemo(() => {
    const top = walk(path, 300).map(({ p }) => new THREE.Vector3(toX(p[0]), (t ? elevation(t, ...p) : 0) + 0.02, toZ(p[1])))
    const bot = [...path].reverse().map(p => new THREE.Vector3(toX(p[0]), -depth, toZ(p[1])))
    return new THREE.BufferGeometry().setFromPoints([...top, ...bot, top[0]])
  }, [JSON.stringify(path), depth, t])
  const obj = useMemo(() => new THREE.Line(geo, new THREE.LineBasicMaterial({ transparent: true, depthTest: false })), [geo])
  ;(obj.material as THREE.LineBasicMaterial).color.set(theme === 'dark' ? '#d5d8da' : '#33383c')
  obj.renderOrder = 60; obj.raycast = () => null
  return <primitive object={obj} />
}

/** Round grip that slides on the surface. Its size stays constant on screen. */
function Grip({ at, onMove, label }: { at: P2; onMove: (p: P2) => void; label: string }) {
  const theme = useStore(s => s.theme), ve = useStore(s => s.ve), { controls, invalidate, gl } = useThree()
  const down = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation()
    const c = controls as any, el = gl.domElement
    if (c) c.enabled = false
    const cam = e.camera, ray = new THREE.Raycaster(), id = e.pointerId
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return
      const r = el.getBoundingClientRect()
      ray.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, 1 - ((ev.clientY - r.top) / r.height) * 2), cam)
      const p = onSurface(ray.ray); if (p) { onMove(p); invalidate() }
    }
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== id) return
      if (c) c.enabled = true
      removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up)
    }
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up)
  }
  const pos: [number, number, number] = [toX(at[0]), 4, toZ(at[1])]
  useFrame(({ camera, size }) => {   // screen position, read by the browser test
    if (label !== 'ew') return
    const v = new THREE.Vector3(pos[0], pos[1] * ve, pos[2]).project(camera)
    ;(window as any).__grip = [(v.x + 1) / 2 * size.width, (1 - v.y) / 2 * size.height]
  })
  return <group position={pos} scale={[1, 1 / ve, 1]} userData={{ label }}>
    <sprite scale={0.011} renderOrder={71}><spriteMaterial map={dot()} sizeAttenuation={false} depthTest={false} transparent color={theme === 'dark' ? '#fff' : '#1b1e20'} /></sprite>
    <sprite scale={0.034} renderOrder={70} onPointerDown={down}><spriteMaterial map={dot()} sizeAttenuation={false} depthTest={false} transparent opacity={0.22} color={theme === 'dark' ? '#fff' : '#1b1e20'} /></sprite>
  </group>
}
let dotTex: THREE.Texture | null = null
function dot() {
  if (dotTex) return dotTex
  const c = document.createElement('canvas'); c.width = c.height = 64
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.beginPath(); g.arc(32, 32, 30, 0, 7); g.fill()
  return (dotTex = new THREE.CanvasTexture(c))
}

function Section({ id }: { id: SectionId }) {
  const s = useStore(st => st.sections[id]), depth = useStore(st => st.depth), section = useStore(st => st.section), win = useStore(st => st.win)
  const path = sectionPath(id, s, win), geo = useCurtain(path, depth), L = pathLength(path)
  const dz = niceStep(depth, 4), dx = niceStep(L, 6)
  const start = path[0], end = path[path.length - 1], ticks: number[] = []
  for (let y = dz; y <= depth + 1e-6; y += dz) ticks.push(y)
  const along = Array.from({ length: Math.floor(L / dx) + 1 }, (_, i) => i * dx)
  const at = (d: number): P2 => {
    let acc = 0
    for (let i = 1; i < path.length; i++) {
      const l = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1])
      if (d <= acc + l || i === path.length - 1) { const t = Math.min(1, (d - acc) / (l || 1)); return [path[i - 1][0] + t * (path[i][0] - path[i - 1][0]), path[i - 1][1] + t * (path[i][1] - path[i - 1][1])] }
      acc += l
    }
    return end
  }
  const mid = at(L * (id === 'ew' ? 0.42 : 0.3))
  return <>
    {onSection(geo, id, path, depth, at)}
    <Grid geo={geo} step={[dx, dz]} />
    <Outline path={path} depth={depth} />
    {ticks.map(y => [start, end].map((p, k) => <Label key={`${y}${k}`} p={[toX(p[0]), -y, toZ(p[1])]} text={`${fmt(y)} km`} cls="tick" pri={5} />))}
    {along.map((d, i) => { const p = at(d); return <Label key={'d' + i} p={[toX(p[0]), -depth, toZ(p[1])]} text={i ? fmt(d) : '0 km'} cls="tick" pri={4} /> })}
    {id === 'line'
      ? s.pts.map((p, i) => <Grip key={i} at={p} label={`point ${i + 1}`} onMove={q => section('line', { pts: s.pts.map((o, j) => (j === i ? q : o)) })} />)
      : <Grip at={mid} label={id} onMove={p => section(id, { pos: +(id === 'ew' ? p[1] : p[0]).toFixed(1) })} />}
  </>
}

export function Sections() {
  const s = useStore(st => st.sections)
  return <>{(['ew', 'ns', 'line'] as const).filter(id => s[id].on && (id !== 'line' || s.line.pts.length > 1)).map(id => <Section key={id} id={id} />)}</>
}
