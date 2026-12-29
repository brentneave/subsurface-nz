import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'
import { heightTexture, loadCoarse, loadMid, loadTile, TILES, type Grid } from '../data'
import { BOUNDS, OFF_MAP, toX, toZ, E0, N0 } from '../geo'
import { IS_WORLD, REGION } from '../regions'
import { useStore } from '../store'

const vert = /* glsl */`
varying vec2 vUv; varying vec3 vMap;
void main(){ vUv = uv; vMap = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`
const frag = /* glsl */`
precision highp float;
uniform sampler2D uH, uMask; uniform vec2 uN; uniform float uStep, uOpacity, uBase;
uniform vec3 uSea, uDeep, uLand, uHigh, uCoast;
varying vec2 vUv; varying vec3 vMap;
void main(){
  if (uBase > .5) {
    vec2 t = (vec2(vMap.x + ${E0.toFixed(1)}, ${N0.toFixed(1)} - vMap.z) - vec2(${BOUNDS.e0.toFixed(1)}, ${BOUNDS.n0.toFixed(1)})) / 100.;
    if (texelFetch(uMask, ivec2(clamp(t, vec2(0.), vec2(${TILES.nx - 1}., ${TILES.ny - 1}.))), 0).r > .5) discard;
  }
  vec2 p = 1. / uN, uv = (vUv * (uN - 1.) + .5) / uN;
  float h = texture2D(uH, uv).r;
  if (h < ${OFF_MAP.toFixed(1)}) discard;
  float gx = texture2D(uH, uv + vec2(p.x,0.)).r - texture2D(uH, uv - vec2(p.x,0.)).r;
  float gy = texture2D(uH, uv + vec2(0.,p.y)).r - texture2D(uH, uv - vec2(0.,p.y)).r;
  vec3 n = normalize(vec3(-vec2(gx, gy) / (2000. * uStep) * ${IS_WORLD ? '20.' : '7.'}, 1.));
  float shade = dot(n, normalize(vec3(-.6, .6, .65)));
  vec3 c = h > 0. ? mix(uLand, uHigh, smoothstep(0., 2200., h)) : mix(uSea, uDeep, smoothstep(0., 4500., -h));
  c *= mix(.62, 1.28, clamp(shade, 0., 1.));
  float coast = 1. - smoothstep(0., 1.4, abs(h) / max(fwidth(h), 1e-3));
  c = mix(c, uCoast, coast * .55);
  gl_FragColor = vec4(c, min(1., uOpacity * (h > 0. ? 1.12 : 1.) + coast * .25));
}`
const PAL = {
  dark: { uSea: '#23282d', uDeep: '#14171a', uLand: '#4a4d50', uHigh: '#7b7e80', uCoast: '#a9aeb2' },
  light: { uSea: '#d3d9de', uDeep: '#b4bcc3', uLand: '#ecebe8', uHigh: '#ffffff', uCoast: '#6d747a' },
}

function patch(g: Grid, stride: number, coarse?: Grid) {
  const nx = (g.nx - 1) / stride + 1, ny = (g.ny - 1) / stride + 1
  const pos = new Float32Array(nx * ny * 3), uv = new Float32Array(nx * ny * 2), idx = new Uint32Array((nx - 1) * (ny - 1) * 6)
  for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++, k++) {
    const e = g.e0 + i * stride * g.step, n = g.n0 + j * stride * g.step
    let h = g.data[j * stride * g.nx + i * stride]
    if (coarse && (i === 0 || j === 0 || i === nx - 1 || j === ny - 1)) {
      // Snap the rim to the coarse mesh so there are no cracks between detail levels.
      const x = (e - coarse.e0) / coarse.step, y = (n - coarse.n0) / coarse.step, a = Math.min(Math.floor(x), coarse.nx - 2), b = Math.min(Math.floor(y), coarse.ny - 2)
      const at = (p: number, q: number) => coarse.data[q * coarse.nx + p], fx = x - a, fy = y - b
      h = (at(a, b) * (1 - fx) + at(a + 1, b) * fx) * (1 - fy) + (at(a, b + 1) * (1 - fx) + at(a + 1, b + 1) * fx) * fy
    }
    pos.set([toX(e), h < OFF_MAP ? 0 : h / 1000, toZ(n)], k * 3); uv.set([i / (nx - 1), j / (ny - 1)], k * 2)
  }
  for (let j = 0, k = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++, k += 6) {
    const a = j * nx + i; idx.set([a, a + 1, a + nx, a + 1, a + nx + 1, a + nx], k)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
  geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeBoundingSphere()
  return geo
}

const mask = new THREE.DataTexture(new Uint8Array(TILES.nx * TILES.ny), TILES.nx, TILES.ny, THREE.RedFormat)
mask.unpackAlignment = 1

function Patch({ geo, grid, isBase }: { geo: THREE.BufferGeometry; grid: Grid; isBase: boolean }) {
  const theme = useStore(s => s.theme), opacity = useStore(s => s.layers.terrain.opacity)
  const [mat, pre] = useMemo(() => {
    const uniforms: Record<string, THREE.IUniform> = {
      uH: { value: heightTexture(grid) }, uMask: { value: mask }, uN: { value: new THREE.Vector2(grid.nx, grid.ny) },
      uStep: { value: grid.step }, uOpacity: { value: 1 }, uBase: { value: isBase ? 1 : 0 },
    }
    for (const k of Object.keys(PAL.dark)) uniforms[k] = { value: new THREE.Vector3() }
    const o = { uniforms, vertexShader: vert, fragmentShader: frag, side: THREE.DoubleSide }
    return [
      new THREE.ShaderMaterial({ ...o, transparent: true, depthWrite: false, depthFunc: THREE.LessEqualDepth }),
      // Depth-only pass first, so ridges do not show through each other.
      new THREE.ShaderMaterial({ ...o, transparent: true, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
    ]
  }, [grid, isBase])
  useEffect(() => () => { mat.uniforms.uH.value.dispose(); mat.dispose(); pre.dispose() }, [mat, pre])
  for (const [k, v] of Object.entries(PAL[theme])) {
    const c = parseInt(v.slice(1), 16); mat.uniforms[k].value.set((c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255)
  }
  mat.uniforms.uOpacity.value = opacity
  return <>
    <mesh geometry={geo} material={pre} renderOrder={50} />
    <mesh geometry={geo} material={mat} renderOrder={51} />
  </>
}

export function Terrain() {
  const on = useStore(s => s.layers.terrain.on), set = useStore(s => s.set), status = useStore(s => s.status)
  const [coarse, setCoarse] = useState<Grid | null>(null), [tex, setTex] = useState<Grid | null>(null)
  const [tiles, setTiles] = useState<Record<string, { grid: Grid; geo: THREE.BufferGeometry }>>({})
  const want = useRef(''), { invalidate } = useThree()
  useEffect(() => {
    let live = true
    status('terrain', 'Loading surface')
    loadCoarse().then(c => {
      if (!live) return
      setCoarse(c); setTex(c)
      return loadMid().then(m => { if (live) { setTex(m); set({ terrain: { coarse: c, mid: m } }); status('terrain', null) } })
    }).catch(() => status('terrain', 'Surface failed to load. Reload to try again.'))
    return () => { live = false }
  }, [])
  const geo = useMemo(() => coarse && patch(coarse, 1), [coarse])
  useFrame(({ camera, controls }) => {
    if (!coarse || !on || !REGION.tiles) return
    const t = (controls as any)?.target as THREE.Vector3 | undefined
    if (!t) return
    const d = camera.position.distanceTo(t), keys: string[] = []
    if (d < 420) {
      const r = Math.min(150, Math.max(40, d * 0.55)), e = t.x + E0 - BOUNDS.e0, n = N0 - t.z - BOUNDS.n0
      for (let j = Math.floor((n - r) / 100); j <= Math.floor((n + r) / 100); j++) for (let i = Math.floor((e - r) / 100); i <= Math.floor((e + r) / 100); i++)
        if (i >= 0 && i < TILES.nx && j >= 0 && j < TILES.ny) keys.push(`${i}_${j}`)
    }
    const k = keys.join()
    if (k === want.current) return
    want.current = k
    Promise.allSettled(keys.map(async key => {
      const [i, j] = key.split('_').map(Number), grid = await loadTile(i, j)
      return [key, grid] as const
    })).then(rs => {
      if (want.current !== k) return
      setTiles(old => {
        const next: typeof old = {}
        for (const r of rs) if (r.status === 'fulfilled') { const [key, grid] = r.value; next[key] = old[key] ?? { grid, geo: patch(grid, 1, coarse) } }
        for (const key in old) if (!next[key]) old[key].geo.dispose()
        const m = mask.image.data as Uint8Array; m.fill(0)
        for (const key in next) { const [i, j] = key.split('_').map(Number); m[j * TILES.nx + i] = 255 }
        mask.needsUpdate = true
        return next
      })
      invalidate()
    })
  })
  if (!on || !geo || !tex) return null
  return <>
    <Patch key={tex.nx} geo={geo} grid={tex} isBase />
    {Object.entries(tiles).map(([k, t]) => <Patch key={k} geo={t.geo} grid={t.grid} isBase={false} />)}
  </>
}
