import * as THREE from 'three'
import { BOUNDS, toX, toZ } from './geo'
import { REGION, REGION_ID } from './regions'

export interface Grid { data: Int16Array; nx: number; ny: number; e0: number; n0: number; step: number } // km
export interface Terrain { coarse: Grid; mid: Grid }

const base = import.meta.env.BASE_URL + 'data/'
const cache = new Map<string, Promise<any>>()
function once<T>(key: string, f: () => Promise<T>): Promise<T> {
  let p = cache.get(key)
  if (!p) { p = f().catch(e => { cache.delete(key); throw e }); cache.set(key, p) }
  return p
}
async function get(path: string) {
  const r = await fetch(base + path)
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`)
  return r
}
export const loadJson = <T,>(path: string) => once<T>(path, async () => (await get(path)).json())
export const loadBin = (path: string) => once<ArrayBuffer>(path, async () => {
  const buf = await (await get(path)).arrayBuffer(), b = new Uint8Array(buf)
  // Some hosts decompress gzip in transit, so look at the bytes rather than trust the name.
  if (b[0] !== 0x1f || b[1] !== 0x8b) return buf
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
})

// Heights are stored as differences along each row, which compress better.
function undelta(buf: ArrayBuffer, nx: number, off = 0, len?: number) {
  const a = new Int16Array(buf, off, len).slice()
  for (let i = 0; i < a.length; i++) if (i % nx) a[i] += a[i - 1]
  return a
}
const { e0, n0 } = BOUNDS, dir = (REGION_ID === 'nz' ? '' : REGION_ID + '/') + 'terrain/'
export const TILES = { nx: (BOUNDS.e1 - e0) / 100, ny: (BOUNDS.n1 - n0) / 100 }
const grid = (step: number) => ({ nx: (BOUNDS.e1 - e0) / step + 1, ny: (BOUNDS.n1 - n0) / step + 1, e0, n0, step })
export const loadCoarse = async (): Promise<Grid> => { const g = grid(REGION.coarse); return { ...g, data: undelta(await loadBin(dir + 'coarse.bin'), g.nx) } }
export const loadMid = async (): Promise<Grid> => { const g = grid(REGION.mid); return { ...g, data: undelta(await loadBin(dir + 'mid.bin'), g.nx) } }
export const loadTile = async (i: number, j: number): Promise<Grid> =>
  ({ data: undelta(await loadBin(`${dir}fine_${i >> 2}_${j >> 2}.bin`), 201, ((j & 3) * 4 + (i & 3)) * 201 * 201 * 2, 201 * 201), nx: 201, ny: 201, e0: e0 + i * 100, n0: n0 + j * 100, step: 0.5 })

/** Regular voxel grid, value 0 = no data. Elevations z run downwards and may be unevenly spaced. */
export interface Volume { data: Uint8Array; nx: number; ny: number; z: number[]; e0: number; n0: number; dx: number; dy: number; vmin: number; vmax: number; units?: string[] }
export interface Part { name: string; v: [number, number]; t: [number, number]; slip?: number | null; lo?: number | null; hi?: number | null; sense?: string | null; dip?: number | null; cat?: string }
export interface Mesh { pos: Float32Array; idx: Uint32Array; part: Uint16Array; parts: Part[]; lo: number[]; hi: number[]; vox?: Omit<Volume, 'data'> }

export const loadVolume = (meta: string, bin: string, pick?: (m: any) => any) => once<Volume>('vol:' + bin, async () => {
  const [m, b] = await Promise.all([loadJson<any>(meta), loadBin(bin)])
  return { ...(pick ? pick(m) : m), data: new Uint8Array(b) }
})
export const loadMesh = (path: string) => once<Mesh>('mesh:' + path, async () => {
  const [m, b] = await Promise.all([loadJson<any>(path + '.json'), loadBin(path + '.bin')])
  const q = new Uint16Array(b, 0, m.nv * 3), pos = new Float32Array(m.nv * 3), part = new Uint16Array(m.nv)
  const at = (i: number, k: number) => m.lo[k] + (q[i * 3 + k] / 65535) * (m.hi[k] - m.lo[k])
  for (let i = 0; i < m.nv; i++) { pos[i * 3] = toX(at(i, 0)); pos[i * 3 + 1] = at(i, 2); pos[i * 3 + 2] = toZ(at(i, 1)) }
  m.parts.forEach((p: Part, k: number) => part.fill(k, p.v[0], p.v[0] + p.v[1]))
  return { pos, idx: new Uint32Array(b.slice(b.byteLength - m.nt * 12)), part, parts: m.parts, lo: m.lo, hi: m.hi, vox: m.vox }
})

/** Fractional index of an elevation in a descending list, or -1 when outside. */
export function zIndex(z: number[], y: number) {
  if (y > z[0] || y < z[z.length - 1]) return -1
  let k = 0
  while (k < z.length - 2 && y < z[k + 1]) k++
  return k + (z[k] - y) / (z[k] - z[k + 1])
}
/** Value at a point: trilinear between valid voxels, or the unit number for a geological grid. Null = no data. */
export function sample(v: Volume, e: number, n: number, y: number): number | null {
  const x = (e - v.e0) / v.dx, j = (n - v.n0) / v.dy, k = zIndex(v.z, y)
  if (k < 0 || x < -0.5 || j < -0.5 || x > v.nx - 0.5 || j > v.ny - 0.5) return null
  const at = (a: number, b: number, c: number) => v.data[(Math.min(c, v.z.length - 1) * v.ny + Math.max(0, Math.min(b, v.ny - 1))) * v.nx + Math.max(0, Math.min(a, v.nx - 1))]
  const near = at(Math.round(x), Math.round(j), Math.round(k))
  if (!near) return null
  if (v.units) return near
  const i0 = Math.floor(x), j0 = Math.floor(j), k0 = Math.floor(k); let s = 0, w = 0
  for (let q = 0; q < 8; q++) {
    const a = q & 1, b = (q >> 1) & 1, c = q >> 2, d = at(i0 + a, j0 + b, k0 + c), f = Math.abs(1 - a - x + i0) * Math.abs(1 - b - j + j0) * Math.abs(1 - c - k + k0)
    if (d) { s += d * f; w += f }
  }
  return v.vmin + ((s / w - 1) / 254) * (v.vmax - v.vmin)
}

export function heightTexture(g: Grid) {
  const h = new Uint16Array(g.data.length)
  for (let i = 0; i < h.length; i++) h[i] = THREE.DataUtils.toHalfFloat(g.data[i])
  const t = new THREE.DataTexture(h, g.nx, g.ny, THREE.RedFormat, THREE.HalfFloatType)
  t.magFilter = t.minFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}
