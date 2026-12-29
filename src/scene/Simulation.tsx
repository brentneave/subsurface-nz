import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import type { Layer } from '../catalog'
import { NONE, ramp } from '../colors'
import { fmt } from '../geo'
import { faultOf, FLASH, FLASH_COLOR, loadSim, SlipState, useTime, YEARS_PER_SECOND } from '../simulation'
import { useStore } from '../store'
import { cutGlsl, cutU, isCut } from './cut'
import { useLoaded } from './DataLayers'

const W = 1024
const vert = /* glsl */`
uniform highp sampler2D uState; uniform float uYear; varying vec3 vMap, vView; varying vec2 vSlip;
void main(){
  int p = gl_VertexID / 3; vec2 s = texelFetch(uState, ivec2(p % ${W}, p / ${W}), 0).rg;
  vSlip = vec2(s.r, max(0., 1. - (uYear - s.g) / ${FLASH.toFixed(1)}));
  vMap = position; vec4 q = modelViewMatrix * vec4(position, 1.); vView = q.xyz; gl_Position = projectionMatrix * q;
}`
const frag = /* glsl */`
precision highp float; varying vec3 vMap, vView; varying vec2 vSlip;
uniform sampler2D uLut; uniform vec2 uRange; uniform vec3 uFlash, uNone; uniform float uOpacity, uIdle;
${cutGlsl}
void main(){
  bool idle = vSlip.x <= 0.;
  if (idle != (uIdle > .5) || cutAway(vMap.xz)) discard;
  vec3 n = normalize(cross(dFdx(vView), dFdy(vView)));
  float t = (log(max(vSlip.x, 1e-3)) - uRange.x) / (uRange.y - uRange.x), f = sqrt(vSlip.y);
  vec3 c = idle ? uNone : mix(texture2D(uLut, vec2(clamp(t, .002, .998), .5)).rgb, uFlash, f);
  gl_FragColor = vec4(c * mix(.72, 1.08, abs(dot(n, normalize(vec3(.35, .5, .8))))), idle ? uOpacity * .2 : mix(uOpacity, 1., f));
}`

/** Fault patches coloured by the slip built up so far, with recent ruptures highlighted. */
export function Simulation({ l }: { l: Layer }) {
  const sim = useLoaded(l, x => loadSim(x.simulation!)), opacity = useStore(s => s.layers[l.id].opacity), { invalidate } = useThree()
  const g = useMemo(() => {
    if (!sim) return null
    const h = Math.ceil(sim.nt / W), state = new SlipState(sim, W * h), tex = new THREE.DataTexture(state.data, W, h, THREE.RGFormat, THREE.FloatType)
    const s = l.scale!, [a, b] = s.trim!, lut = new Uint8Array(1024)
    for (let i = 0; i < 256; i++) lut.set([...ramp(s.ramp, a + (i / 255) * (b - a)), 255], i * 4)
    const lutTex = new THREE.DataTexture(lut, 256, 1); lutTex.needsUpdate = true; tex.needsUpdate = true
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(sim.pos, 3)); geo.computeBoundingSphere()
    const shared = { ...cutU, uState: { value: tex }, uYear: { value: 0 }, uLut: { value: lutTex }, uRange: { value: new THREE.Vector2(Math.log(s.min), Math.log(s.max)) }, uOpacity: { value: 1 },
      uFlash: { value: new THREE.Vector3(...FLASH_COLOR).divideScalar(255) }, uNone: { value: new THREE.Vector3(...NONE).divideScalar(255) } }
    // Patches that have not slipped yet are drawn separately, so their faint colour never hides the others.
    const mat = (idle: number) => new THREE.ShaderMaterial({ uniforms: { ...shared, uIdle: { value: idle } }, vertexShader: vert, fragmentShader: frag, side: THREE.DoubleSide, transparent: true, depthWrite: !idle })
    return { state, tex, lutTex, geo, shared, live: mat(0), idle: mat(1) }
  }, [sim])
  useEffect(() => () => { if (g) { g.tex.dispose(); g.lutTex.dispose(); g.geo.dispose(); g.live.dispose(); g.idle.dispose() } }, [g])
  useEffect(() => { useTime.setState({ sim }); return () => useTime.setState({ sim: null, playing: false }) }, [sim])
  useEffect(() => useTime.subscribe(() => invalidate()), [invalidate])
  useFrame((_, dt) => {
    if (!g || !sim) return
    let { year, playing } = useTime.getState()
    if (playing) {
      year = Math.min(sim.span, year + Math.min(dt, 0.1) * YEARS_PER_SECOND)
      useTime.setState({ year, playing: year < sim.span }); invalidate()
    }
    g.shared.uYear.value = year
    if (g.state.to(year)) g.tex.needsUpdate = true
  })
  if (!g || !sim) return null
  g.shared.uOpacity.value = opacity; g.live.depthWrite = opacity > 0.3
  const click = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta >= 6 || useStore.getState().drawing || isCut(e.point.x, e.point.z)) return
    e.stopPropagation()
    const p = Math.floor(e.face!.a / 3), f = faultOf(sim, p), slip = g.state.data[p * 2], y = g.state.data[p * 2 + 1], now = useTime.getState().year
    const past = slip > 0 ? `${fmt(+slip.toPrecision(2))} m of slip here by model year ${Math.round(now).toLocaleString('en-NZ')}, last ruptured in year ${Math.round(y).toLocaleString('en-NZ')}` : `no rupture here by model year ${Math.round(now).toLocaleString('en-NZ')}`
    useStore.getState().set({ info: { id: l.id, reading: `${f.name}: ${past}. Average rate in the model ${fmt(f.rate)} mm/yr` } })
  }
  return <>
    <mesh geometry={g.geo} material={g.live} renderOrder={5 + l.rank} onClick={click} />
    <mesh geometry={g.geo} material={g.idle} renderOrder={6 + l.rank} raycast={() => null} />
  </>
}
