import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { useThree, type ThreeEvent } from '@react-three/fiber'
import { isVisible, LAYERS, type Layer } from '../catalog'
import { faultColor, unitColor, volumeLut } from '../colors'
import { loadMesh, loadVolume, sample, type Mesh, type Part, type Volume } from '../data'
import { E0, N0, fmt, toX, toZ, type P2, type SectionId } from '../geo'
import { useStore } from '../store'
import { cutGlsl, cutU, isCut } from './cut'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'
import { REGION } from '../regions'

export const layerMesh = (l: Layer) => loadMesh(l.mesh!)
export const layerVolume = (l: Layer) => l.volume ? loadVolume(l.volume + '.json', l.volume + '.bin')
  : loadVolume(l.mesh + '.json', l.mesh + '_vox.bin', m => m.vox)

/** Loads a layer's data the first time it is shown. */
export function useLoaded<T>(l: Layer, f: (l: Layer) => Promise<T>, want = true) {
  const on = useStore(s => isVisible(l, s.layers[l.id].on, s.win.r)), status = useStore(s => s.status), [d, set] = useState<T | null>(null), { invalidate } = useThree()
  useEffect(() => {
    if (!on || !want || d) return
    let live = true
    status(l.id, 'Loading')
    f(l).then(x => { if (live) { set(x); status(l.id, null); invalidate() } }, () => status(l.id, 'Could not load. Switch the layer off and on to retry.'))
    return () => { live = false }
  }, [on, want])
  return on ? d : null
}

const volFrag = /* glsl */`
precision highp float; precision highp sampler3D;
uniform sampler3D uVol; uniform sampler2D uLut; uniform vec3 uDim; uniform vec4 uGrid; uniform float uZ[32]; uniform float uUniform, uOpacity, uUnits, uCuts, uEven;
varying vec3 vMap;
${cutGlsl}
float zi(float y){
  int n = int(uDim.z);
  if (uEven > .5) { float k = (uZ[0] - y) / (uZ[0] - uZ[1]); return k < 0. || k > uDim.z - 1. ? -1. : k; }
  if (y > uZ[0] || y < uZ[n - 1]) return -1.;
  for (int k = 0; k < 31; k++) { if (k >= n - 1) break; if (y >= uZ[k + 1]) return float(k) + (uZ[k] - y) / (uZ[k] - uZ[k + 1]); }
  return uDim.z - 1.;
}
float at(ivec3 p){ return texelFetch(uVol, clamp(p, ivec3(0), ivec3(uDim) - 1), 0).r; }
void main(){
  if (uCuts > .5 && cutAway(vMap.xz)) discard;
  vec3 p = vec3((vMap.x - uGrid.x) / uGrid.z, (uGrid.y - vMap.z) / uGrid.w, zi(vMap.y));
  if (p.z < 0. || any(lessThan(p.xy, vec2(-.5))) || any(greaterThan(p.xy, uDim.xy - .5))) discard;
  float near = at(ivec3(floor(p + .5)));
  if (near <= 0.) discard;
  float v = near;
  if (uUnits < .5) {
    ivec3 b = ivec3(floor(p)); vec3 f = p - vec3(b); float s = 0., w = 0.;
    for (int q = 0; q < 8; q++) {
      ivec3 o = ivec3(q & 1, (q >> 1) & 1, q >> 2); float d = at(b + o);
      vec3 m = mix(1. - f, f, vec3(o)); float g = m.x * m.y * m.z;
      if (d > 0.) { s += d * g; w += g; }
    }
    v = s / max(w, 1e-6);
  }
  gl_FragColor = vec4(texture2D(uLut, vec2((v * 255. + .5) / 256., .5)).rgb, uOpacity);
}`
const mapVert = 'varying vec3 vMap; void main(){ vMap = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }'

function useVolumeMaterial(l: Layer, v: Volume | null, cuts: boolean) {
  const mat = useMemo(() => {
    if (!v) return null
    const t = new THREE.Data3DTexture(v.data as any, v.nx, v.ny, v.z.length)
    t.format = THREE.RedFormat; t.unpackAlignment = 1; t.needsUpdate = true
    const even = v.z.length > 32, z = new Float32Array(32).fill(-1e6); v.z.slice(0, 32).forEach((q, i) => { z[i] = q })
    return new THREE.ShaderMaterial({
      uniforms: { ...cutU, uVol: { value: t }, uLut: { value: volumeLut(l, v.vmin, v.vmax) }, uDim: { value: new THREE.Vector3(v.nx, v.ny, v.z.length) },
        uGrid: { value: new THREE.Vector4(toX(v.e0), toZ(v.n0), v.dx, v.dy) }, uZ: { value: z }, uEven: { value: even ? 1 : 0 }, uUnits: { value: l.units ? 1 : 0 }, uCuts: { value: cuts ? 1 : 0 }, uOpacity: { value: 1 } },
      vertexShader: mapVert, fragmentShader: volFrag, side: THREE.DoubleSide, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    })
  }, [v])
  useEffect(() => () => { if (mat) { mat.uniforms.uVol.value.dispose(); mat.uniforms.uLut.value.dispose(); mat.dispose() } }, [mat])
  return mat
}

export function reading(l: Layer, value: number, e: number, n: number, y: number) {
  const what = l.units ? l.units[value - 1] : `${l.scale!.label} ${value.toFixed(1)} ${l.scale!.unit}`
  return `${what}, ${y >= 0 ? `${fmt(+y.toFixed(2))} km above` : `${fmt(+(-y).toFixed(y > -10 ? 2 : 1))} km below`} sea level, at ${REGION.grid} ${Math.round(e)} km E, ${Math.round(n)} km N`
}
const tap = (e: ThreeEvent<MouseEvent>) => e.delta < 6 && !useStore.getState().drawing
function pickVolume(l: Layer, v: Volume, e: ThreeEvent<MouseEvent>, cuts: boolean) {
  if (!tap(e) || (cuts && isCut(e.point.x, e.point.z))) return
  const E = e.point.x + E0, N = N0 - e.point.z, y = e.point.y / useStore.getState().ve, a = sample(v, E, N, y)
  if (a == null) return
  e.stopPropagation(); useStore.getState().set({ info: { id: l.id, reading: reading(l, a, E, N, y) } })
}

/** One volume painted on one section curtain. */
export function VolumeOnSection({ l, geo }: { l: Layer; geo: THREE.BufferGeometry }) {
  const v = useLoaded(l, layerVolume), mat = useVolumeMaterial(l, v, false), opacity = useStore(s => s.layers[l.id].opacity)
  if (!v || !mat) return null
  mat.uniforms.uOpacity.value = opacity
  return <mesh geometry={geo} material={mat} renderOrder={20 + l.rank} onClick={e => pickVolume(l, v, e, false)} />
}

/** Horizontal slice through a volume at a chosen depth. */
function DepthSlice({ l }: { l: Layer }) {
  const s = useStore(st => st.layers[l.id]), v = useLoaded(l, layerVolume, s.slice), mat = useVolumeMaterial(l, v, true)
  const geo = useMemo(() => {
    if (!v) return null
    const x0 = toX(v.e0), x1 = x0 + v.dx * (v.nx - 1), z0 = toZ(v.n0), z1 = z0 - v.dy * (v.ny - 1), y = -s.depth
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeBoundingSphere()
    return g
  }, [v, s.depth])
  useEffect(() => () => geo?.dispose(), [geo])
  if (!v || !mat || !geo || !s.slice) return null
  mat.uniforms.uOpacity.value = s.opacity
  return <mesh geometry={geo} material={mat} renderOrder={10 + l.rank} onClick={e => pickVolume(l, v, e, true)} />
}

const titled = (n: string) => /fault|zone|boundary|thrust|ridge|trench/i.test(n) ? n : `${n} fault`
const describe = (p: Part) => {
  const range = p.lo != null || p.hi != null ? ` (${p.lo ?? 0}–${p.hi ?? '?'})` : ''
  return [titled(p.name), p.sense, p.slip ? `${p.cat === 'Bird 2003' ? 'plate motion' : 'slip rate'} ${p.slip} mm/yr${range}` : 'slip rate not given', p.dip ? `dip ${p.dip}°` : null, p.cat ? `source ${p.cat}` : null].filter(Boolean).join(', ')
}

/** Top edges of the surfaces as lines of constant width. The first half of each part's vertices is its trace. */
function Traces({ l, m }: { l: Layer; m: Mesh }) {
  const { invalidate, raycaster } = useThree(), opacity = useStore(s => s.layers[l.id].opacity)
  const [obj, owner] = useMemo(() => {
    const pos: number[] = [], col: number[] = [], own: number[] = []
    m.parts.forEach((p, k) => {
      const c = faultColor(l, p).map(v => v / 255)
      for (let i = p.v[0]; i < p.v[0] + p.v[1] / 2 - 1; i++) { pos.push(...m.pos.subarray(i * 3, i * 3 + 6)); col.push(...c, ...c); own.push(k) }
    })
    const g = new LineSegmentsGeometry(); g.setPositions(pos); g.setColors(col)
    const o = new LineSegments2(g, new LineMaterial({ vertexColors: true, linewidth: 1.6, transparent: true, depthTest: false }))
    o.renderOrder = 80; o.frustumCulled = false
    return [o, own]
  }, [m])
  useEffect(() => { raycaster.params.Line2 = { threshold: 10 }; invalidate(); return () => { obj.geometry.dispose(); obj.material.dispose() } }, [obj])
  obj.material.opacity = Math.min(1, opacity * 1.6)
  const click = (e: ThreeEvent<MouseEvent>) => { if (!tap(e)) return; e.stopPropagation(); useStore.getState().set({ info: { id: l.id, reading: describe(m.parts[owner[e.faceIndex!]]) } }) }
  return <primitive object={obj} onClick={click} />
}

const meshVert = 'attribute vec3 tint; varying vec3 vTint; varying vec3 vMap; varying vec3 vView; void main(){ vTint = tint; vMap = position; vec4 p = modelViewMatrix * vec4(position,1.); vView = p.xyz; gl_Position = projectionMatrix * p; }'
const meshFrag = /* glsl */`
precision highp float; varying vec3 vTint, vMap, vView; uniform float uOpacity, uCuts;
${cutGlsl}
void main(){
  if (uCuts > .5 && cutAway(vMap.xz)) discard;
  vec3 n = normalize(cross(dFdx(vView), dFdy(vView)));
  gl_FragColor = vec4(vTint * mix(.72, 1.08, abs(dot(n, normalize(vec3(.35, .5, .8))))), uOpacity);
}`
function MeshLayer({ l }: { l: Layer }) {
  const m = useLoaded(l, layerMesh), opacity = useStore(s => s.layers[l.id].opacity), solid = !!l.units
  const [geo, mat] = useMemo(() => {
    if (!m) return [null, null]
    const tint = new Uint8Array(m.pos.length), g = new THREE.BufferGeometry()
    m.parts.forEach((p, k) => { const c = solid ? unitColor(l, k) : faultColor(l, p); for (let i = p.v[0]; i < p.v[0] + p.v[1]; i++) tint.set(c, i * 3) })
    g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); g.setAttribute('tint', new THREE.BufferAttribute(tint, 3, true)); g.setIndex(new THREE.BufferAttribute(m.idx, 1)); g.computeBoundingSphere()
    return [g, new THREE.ShaderMaterial({ uniforms: { ...cutU, uOpacity: { value: 1 }, uCuts: { value: 1 } }, vertexShader: meshVert, fragmentShader: meshFrag, side: THREE.DoubleSide, transparent: true })]
  }, [m])
  useEffect(() => () => { geo?.dispose(); mat?.dispose() }, [geo, mat])
  if (!m || !geo || !mat) return null
  mat.uniforms.uOpacity.value = opacity; mat.depthWrite = opacity > 0.5
  const click = (e: ThreeEvent<MouseEvent>) => {
    if (!tap(e) || isCut(e.point.x, e.point.z)) return
    e.stopPropagation()
    const p = m.parts[m.part[e.face!.a]], y = e.point.y / useStore.getState().ve
    const text = solid ? reading(l, m.part[e.face!.a] + 1, e.point.x + E0, N0 - e.point.z, y)
      : describe(p)
    useStore.getState().set({ info: { id: l.id, reading: text } })
  }
  return <><mesh geometry={geo} material={mat} renderOrder={5 + l.rank} onClick={click} />{l.trace && <Traces l={l} m={m} />}</>
}

/** Lines where a mesh crosses the vertical planes under a path. Returns [distance, y, distance, y, part]... */
export function crossings(m: Mesh, path: P2[]) {
  const out: number[] = [], { pos, idx } = m; let acc = 0
  for (let s = 1; s < path.length; s++) {
    const ax = toX(path[s - 1][0]), az = toZ(path[s - 1][1]), dx = toX(path[s][0]) - ax, dz = toZ(path[s][1]) - az, L = Math.hypot(dx, dz)
    if (L < 1e-6) continue
    const ux = dx / L, uz = dz / L
    for (const [k, p] of m.parts.entries()) for (let i = p.t[0] * 3; i < (p.t[0] + p.t[1]) * 3; i += 3) {
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3
      const da = (pos[a] - ax) * uz - (pos[a + 2] - az) * ux, db = (pos[b] - ax) * uz - (pos[b + 2] - az) * ux, dc = (pos[c] - ax) * uz - (pos[c + 2] - az) * ux
      if ((da > 0) === (db > 0) && (db > 0) === (dc > 0)) continue
      const q: number[] = []
      for (const [i0, d0, i1, d1] of [[a, da, b, db], [b, db, c, dc], [c, dc, a, da]]) if ((d0 > 0) !== (d1 > 0)) {
        const t = d0 / (d0 - d1), x = pos[i0] + t * (pos[i1] - pos[i0]), y = pos[i0 + 1] + t * (pos[i1 + 1] - pos[i0 + 1]), z = pos[i0 + 2] + t * (pos[i1 + 2] - pos[i0 + 2])
        q.push((x - ax) * ux + (z - az) * uz, y)
      }
      // clip to this leg
      let [s0, y0, s1, y1] = q
      if (Math.max(s0, s1) < 0 || Math.min(s0, s1) > L) continue
      const cl = (u: number) => { const t = Math.abs(s1 - s0) < 1e-9 ? 0 : (u - s0) / (s1 - s0); return y0 + t * (y1 - y0) }
      const e0 = Math.max(0, Math.min(L, s0)), e1 = Math.max(0, Math.min(L, s1)), f0 = e0 === s0 ? y0 : cl(e0), f1 = e1 === s1 ? y1 : cl(e1)
      out.push(acc + e0, f0, acc + e1, f1, k)
    }
    acc += L
  }
  return out
}

export function CrossingLines({ l, path, depth, place }: { l: Layer; path: P2[]; depth: number; place: (d: number) => P2 }) {
  const m = useLoaded(l, layerMesh)
  const obj = useMemo(() => {
    if (!m) return null
    const q = crossings(m, path), pos: number[] = [], col: number[] = []
    for (let i = 0; i < q.length; i += 5) {
      if (q[i + 1] < -depth && q[i + 3] < -depth) continue
      const c = faultColor(l, m.parts[q[i + 4]]).map(v => v / 255)
      for (const j of [0, 2]) { const p = place(q[i + j]); pos.push(toX(p[0]), Math.max(-depth, q[i + j + 1]), toZ(p[1])); col.push(...c) }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
    const o = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true })); o.renderOrder = 40; o.raycast = () => null; o.frustumCulled = false
    return o
  }, [m, JSON.stringify(path), depth])
  useEffect(() => () => { obj?.geometry.dispose() }, [obj])
  return obj && <primitive object={obj} />
}

export const DATA = LAYERS.filter(l => l.kind === 'data')
export const DataLayers = () => <>{DATA.map(l => <group key={l.id}>{l.mesh && <MeshLayer l={l} />}{l.slice != null && <DepthSlice l={l} />}</group>)}</>
export const onSection = (geo: THREE.BufferGeometry, _: SectionId, path: P2[], depth: number, place: (d: number) => P2) =>
  DATA.map(l => l.volume || l.units ? <VolumeOnSection key={l.id} l={l} geo={geo} /> : <CrossingLines key={l.id} l={l} path={path} depth={depth} place={place} />)
