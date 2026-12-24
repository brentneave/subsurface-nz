import * as THREE from 'three'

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

export const loadCoarse = async (): Promise<Grid> => ({ data: new Int16Array(await loadBin('terrain/coarse.bin')), nx: 326, ny: 401, e0: 1000, n0: 4700, step: 4 })
export const loadMid = async (): Promise<Grid> => ({ data: new Int16Array(await loadBin('terrain/mid.bin')), nx: 1301, ny: 1601, e0: 1000, n0: 4700, step: 1 })
export const loadTile = async (i: number, j: number): Promise<Grid> =>
  ({ data: new Int16Array(await loadBin(`terrain/fine_${i >> 2}_${j >> 2}.bin`), ((j & 3) * 4 + (i & 3)) * 201 * 201 * 2, 201 * 201), nx: 201, ny: 201, e0: 1000 + i * 100, n0: 4700 + j * 100, step: 0.5 })

export function heightTexture(g: Grid) {
  const h = new Uint16Array(g.data.length)
  for (let i = 0; i < h.length; i++) h[i] = THREE.DataUtils.toHalfFloat(g.data[i])
  const t = new THREE.DataTexture(h, g.nx, g.ny, THREE.RedFormat, THREE.HalfFloatType)
  t.magFilter = t.minFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}
