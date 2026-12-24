import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { simplify, toX, toZ, type P2 } from '../geo'
import { useStore } from '../store'
import { Label, LabelLayout } from './Labels'
import { onSurface, Sections } from './Sections'
import { Terrain } from './Terrain'

const PLACES: [string, number, number, number][] = [
  ['Auckland', 1757, 5920, 3], ['Wellington', 1749, 5428, 3], ['Christchurch', 1570, 5180, 3], ['Dunedin', 1406, 4917, 3], ['New Plymouth', 1693, 5676, 2],
  ['Gisborne', 2037, 5706, 2], ['Napier', 1937, 5621, 1], ['Nelson', 1623, 5430, 1], ['Queenstown', 1259, 5006, 1], ['Greymouth', 1453, 5298, 1],
]

function Controls() {
  const { camera, gl, invalidate, size } = useThree(), set3 = useThree(s => s.set), fly = useStore(s => s.fly), drawing = useStore(s => s.drawing)
  const goal = useRef<{ t: THREE.Vector3; p: THREE.Vector3; k: number } | null>(null)
  const c = useMemo(() => new OrbitControls(camera, gl.domElement), [camera, gl])
  useEffect(() => {
    const portrait = size.width < size.height
    c.enableDamping = true; c.dampingFactor = 0.12; c.screenSpacePanning = false; c.minDistance = 8; c.maxDistance = 4500; c.maxPolarAngle = Math.PI * 0.97
    c.target.set(20, -40, 0); camera.position.set(420, portrait ? 2100 : 1180, portrait ? 2250 : 1350)
    c.addEventListener('change', () => invalidate()); c.addEventListener('start', () => { goal.current = null })
    set3({ controls: c as any }); c.update()
    return () => c.dispose()
  }, [c])
  useEffect(() => { c.enabled = !drawing }, [c, drawing])
  useEffect(() => {
    if (!fly) return
    const t = new THREE.Vector3(toX(fly.e), -fly.depth * useStore.getState().ve * 0.5, toZ(fly.n)), r = fly.size * (size.width < size.height ? 2.6 : 1.6)
    goal.current = { t, p: t.clone().add(new THREE.Vector3(0.45, 0.6, 0.9).multiplyScalar(r)), k: 0 }; invalidate()
  }, [fly])
  useFrame((_, dt) => {
    const g = goal.current
    if (g) {
      const a = 1 - Math.exp(-Math.min(dt, 0.05) * 6)
      c.target.lerp(g.t, a); camera.position.lerp(g.p, a)
      if (camera.position.distanceTo(g.p) < 0.5) goal.current = null
      invalidate()
    }
    c.update()
    const d = camera.position.distanceTo(c.target), near = Math.max(0.05, d / 200)
    if (Math.abs((camera as any).near / near - 1) > 0.1) { (camera as any).near = near; (camera as any).far = d + 6000; camera.updateProjectionMatrix() }
  })
  return null
}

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
      st.section('line', { on: true, pts: simplify(cur, span * 0.04) }); st.set({ drawing: false, profile: 'line' })
    }
    el.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up)
    return () => { el.removeEventListener('pointerdown', down); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up) }
  }, [drawing, gl, camera, size])
  const obj = useMemo(() => { const l = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ depthTest: false, transparent: true, color: '#9aa0a5' })); l.renderOrder = 80; l.frustumCulled = false; return l }, [])
  useEffect(() => { obj.geometry.dispose(); obj.geometry = new THREE.BufferGeometry().setFromPoints(pts.map(p => new THREE.Vector3(toX(p[0]), 4, toZ(p[1])))) }, [pts])
  return pts.length > 1 ? <primitive object={obj} /> : null
}

export function Scene() {
  const ve = useStore(s => s.ve), theme = useStore(s => s.theme), on = useStore(s => s.layers.terrain.on)
  return <Canvas frameloop="demand" dpr={[1, 2]} camera={{ fov: 32, near: 5, far: 9000 }} gl={{ antialias: true, powerPreference: 'high-performance' }} flat linear
    style={{ background: theme === 'dark' ? '#0c0e10' : '#f4f5f6' }}>
    <Controls />
    <group scale={[1, ve, 1]}>
      <Terrain />
      <Sections />
      <Draw />
      {on && PLACES.map(([t, e, n, p]) => <Label key={t} p={[toX(e), 0.3, toZ(n)]} text={t} cls="place" pri={p} />)}
    </group>
    <LabelLayout ve={ve} />
  </Canvas>
}
