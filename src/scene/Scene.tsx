import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { CENTRE, E0, N0, BOUNDS, SIZE, sectionPath, simplify, toX, toZ, type P2, type SectionId } from '../geo'
import { useStore } from '../store'
import { Label, LabelLayout } from './Labels'
import { onSurface, Sections } from './Sections'
import { Terrain } from './Terrain'
import { DataLayers } from './DataLayers'
import { Past } from './Past'
import { Simulation } from './Simulation'
import { layerById, LAYERS } from '../catalog'
import { setCut } from './cut'
import { IS_WORLD, REGION } from '../regions'

const PLACES: [string, number, number, number][] = REGION.places ?? [
  ['Auckland', 1757, 5920, 3], ['Wellington', 1749, 5428, 3], ['Christchurch', 1570, 5180, 3], ['Dunedin', 1406, 4917, 3], ['New Plymouth', 1693, 5676, 2],
  ['Gisborne', 2037, 5706, 2], ['Napier', 1937, 5621, 1], ['Nelson', 1623, 5430, 1], ['Queenstown', 1259, 5006, 1], ['Greymouth', 1453, 5298, 1],
]

/** Where to look from for a view of part of the map. The world is seen from nearly overhead. */
const DIR = IS_WORLD ? new THREE.Vector3(0, 1.1, 0.5) : new THREE.Vector3(0.45, 0.55, 0.95)
type Fly = { e: number; n: number; size: number; depth: number; ve: number }
function framing(f: Fly, portrait: boolean) {
  const t = new THREE.Vector3(toX(f.e), -f.depth * f.ve * 0.4, toZ(f.n))
  return { t, p: t.clone().add(DIR.clone().multiplyScalar(f.size * (portrait ? 2.6 : 1.6))) }
}

function Controls() {
  const { camera, gl, invalidate, size } = useThree(), set3 = useThree(s => s.set), fly = useStore(s => s.fly), drawing = useStore(s => s.drawing)
  const goal = useRef<{ t: THREE.Vector3; p: THREE.Vector3; k: number } | null>(null)
  const c = useMemo(() => new OrbitControls(camera, gl.domElement), [camera, gl])
  useEffect(() => {
    const portrait = size.width < size.height
    c.enableDamping = true; c.dampingFactor = 0.12; c.screenSpacePanning = false; c.minDistance = 8 * Math.max(1, SIZE); c.maxDistance = 4500 * Math.max(0.4, SIZE); c.maxPolarAngle = Math.PI * 0.97
    if (REGION.home) { const v = framing(REGION.home, portrait); c.target.copy(v.t); camera.position.copy(v.p) }
    else { c.target.set(portrait ? 20 : -150, -160, portrait ? 60 : 90); camera.position.set(portrait ? 410 : 240, portrait ? 2250 : 1330, portrait ? 2320 : 1840) }
    c.addEventListener('change', () => invalidate()); c.addEventListener('start', () => { goal.current = null })
    set3({ controls: c as any }); c.update()
    return () => c.dispose()
  }, [c])
  useEffect(() => { c.enabled = !drawing }, [c, drawing])
  useEffect(() => {
    if (!fly) return
    goal.current = { ...framing(fly, size.width < size.height), k: 0 }; invalidate()
  }, [fly])
  useFrame((_, dt) => {
    const g = goal.current
    if (g) {
      const a = 1 - Math.exp(-Math.min(dt, 0.3) * 6)
      c.target.lerp(g.t, a); camera.position.lerp(g.p, a)
      if (camera.position.distanceTo(g.p) < 0.5 * Math.max(1, SIZE)) goal.current = null
      invalidate()
    }
    c.update()
    const d = camera.position.distanceTo(c.target), near = Math.max(0.05, d / 200)
    if (Math.abs((camera as any).near / near - 1) > 0.1) { (camera as any).near = near; (camera as any).far = d + 6000 * Math.max(1, SIZE); camera.updateProjectionMatrix() }
    // Keep the sections spanning the view. Coarse steps, so they do not jitter while panning.
    const st = useStore.getState(), t = g ? g.t : c.target, D = g ? g.p.distanceTo(g.t) : d, r = Math.min(1000 * SIZE, 2 ** (Math.ceil(Math.log2(Math.max(8, D * 0.42)) * 2) / 2)), q = r / 3
    const cl = (v: number, a: number, b: number) => Math.max(a, Math.min(b, Math.round(v / q) * q))
    const all = r > 700 * SIZE, w = all ? { ...CENTRE, r: 1000 * SIZE } : { r, e: cl(t.x + E0, BOUNDS.e0, BOUNDS.e1), n: cl(N0 - t.z, BOUNDS.n0, BOUNDS.n1) }
    if (w.r !== st.win.r || w.e !== st.win.e || w.n !== st.win.n) st.set({ win: w })
    const paths: Partial<Record<SectionId, P2[]>> = {}
    for (const id of ['ew', 'ns', 'line'] as const) if (st.sections[id].on) paths[id] = sectionPath(id, st.sections[id], st.win)
    setCut(paths, st.cut, camera.position)
  })
  return null
}

function legs(p: P2[], tol: number): P2[] { const q = simplify(p, tol); return q.length > 8 ? legs(p, tol * 1.5) : q }

function Draw() {
  const drawing = useStore(s => s.drawing), { gl, camera, invalidate, size } = useThree(), [pts, setPts] = useState<P2[]>([])
  useEffect(() => {
    if (!drawing) return
    const el = gl.domElement, ray = new THREE.Raycaster(); let cur: P2[] = [], id = -1
    const at = (e: PointerEvent) => {
      const r = el.getBoundingClientRect()
      ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera)
      return onSurface(ray.ray)
    }
    const down = (e: PointerEvent) => { if (id < 0) { id = e.pointerId; const p = at(e); cur = p ? [p] : [] } }
    const move = (e: PointerEvent) => { if (e.pointerId !== id) return; const p = at(e); if (p) { cur = [...cur, p]; setPts(cur); invalidate() } }
    const up = (e: PointerEvent) => {
      if (e.pointerId !== id) return
      id = -1; setPts([])
      const span = Math.max(...cur.map(p => Math.hypot(p[0] - cur[0][0], p[1] - cur[0][1])), 0)
      if (span < camera.position.length() * 0.004 + 1) return
      const st = useStore.getState()
      st.section('line', { on: true, pts: legs(cur, span * 0.04) }); st.set({ drawing: false, profile: 'line' })
    }
    el.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up)
    return () => { el.removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up) }
  }, [drawing, gl, camera, size])
  const obj = useMemo(() => { const l = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ depthTest: false, transparent: true, color: '#9aa0a5' })); l.renderOrder = 80; l.frustumCulled = false; return l }, [])
  useEffect(() => { obj.geometry.dispose(); obj.geometry = new THREE.BufferGeometry().setFromPoints(pts.map(p => new THREE.Vector3(toX(p[0]), 4, toZ(p[1])))) }, [pts])
  return pts.length > 1 ? <primitive object={obj} /> : null
}

export function Scene() {
  const ve = useStore(s => s.ve), cut = useStore(s => s.cut), theme = useStore(s => s.theme), on = useStore(s => s.layers.terrain.on)
  return <Canvas frameloop="demand" dpr={[1, matchMedia('(pointer: coarse)').matches ? 1.75 : 2]} camera={{ fov: 32, near: 5, far: 9000 * Math.max(1, SIZE) }} gl={{ antialias: true, powerPreference: 'high-performance' }} flat linear
    style={{ background: theme === 'dark' ? '#0c0e10' : '#f4f5f6' }}>
    <Controls />
    <group scale={[1, ve, 1]}>
      <Terrain />
      <DataLayers />
      {LAYERS.filter(l => l.simulation).map(l => <Simulation key={l.id} l={l} />)}
      {layerById('past') && <Past l={layerById('past')!} />}
      <Sections />
      <Draw />
      {on && PLACES.map(([t, e, n, p]) => <Label key={t} p={[toX(e), 0.3, toZ(n)]} text={t} cls="place" pri={p} />)}
    </group>
    <LabelLayout ve={ve} key={String(cut)} />
  </Canvas>
}
