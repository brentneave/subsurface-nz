import type { Terrain } from './data'
import { REGION } from './regions'

// Scene units are kilometres. x = east, y = up, z = south, relative to an origin in the region's own projection.
const [e0, e1, n0, n1] = REGION.bounds
export const BOUNDS = { e0, e1, n0, n1 }
export const CENTRE = { e: (e0 + e1) / 2, n: (n0 + n1) / 2 }
export const [E0, N0] = REGION.origin ?? [CENTRE.e, CENTRE.n]
/** Size of the map compared with New Zealand's, for camera limits and offsets. */
export const SIZE = Math.max((e1 - e0) / 1500, (n1 - n0) / 1900)
export const toX = (eKm: number) => eKm - E0
export const toZ = (nKm: number) => N0 - nKm
export type P2 = [number, number] // easting, northing in km
export type SectionId = 'ew' | 'ns' | 'line'
export const SECTION_NAMES: Record<SectionId, string> = { ew: 'East–west', ns: 'North–south', line: 'Drawn line' }

export interface SectionState { on: boolean; pos: number; pts: P2[] }

/** Part of the map in view. East-west and north-south sections are drawn across it, so their scales stay readable. */
export interface Win { e: number; n: number; r: number }
export function sectionPath(id: SectionId, s: SectionState, w: Win): P2[] {
  if (id === 'ew') return [[Math.max(BOUNDS.e0, w.e - w.r), s.pos], [Math.min(BOUNDS.e1, w.e + w.r), s.pos]]
  if (id === 'ns') return [[s.pos, Math.max(BOUNDS.n0, w.n - w.r)], [s.pos, Math.min(BOUNDS.n1, w.n + w.r)]]
  return s.pts
}
export const pathLength = (p: P2[]) => p.slice(1).reduce((a, q, i) => a + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0)

/** Evenly resample a path; returns points with their distance along it. */
export function walk(path: P2[], n: number): { p: P2; d: number }[] {
  const L = pathLength(path), out: { p: P2; d: number }[] = []
  let seg = 0, acc = 0
  for (let i = 0; i <= n; i++) {
    const d = (L * i) / n
    let l = Math.hypot(path[seg + 1][0] - path[seg][0], path[seg + 1][1] - path[seg][1])
    while (d > acc + l + 1e-9 && seg < path.length - 2) {
      acc += l; seg++
      l = Math.hypot(path[seg + 1][0] - path[seg][0], path[seg + 1][1] - path[seg][1])
    }
    const t = l ? (d - acc) / l : 0
    out.push({ p: [path[seg][0] + t * (path[seg + 1][0] - path[seg][0]), path[seg][1] + t * (path[seg + 1][1] - path[seg][1])], d })
  }
  return out
}

/** Ramer–Douglas–Peucker, so a finger-drawn line becomes a few straight legs. */
export function simplify(p: P2[], tol: number): P2[] {
  if (p.length < 3) return p
  const [a, b] = [p[0], p[p.length - 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9
  let m = 0, k = 0
  for (let i = 1; i < p.length - 1; i++) {
    const d = Math.abs((b[0] - a[0]) * (a[1] - p[i][1]) - (a[0] - p[i][0]) * (b[1] - a[1])) / L
    if (d > m) { m = d; k = i }
  }
  return m > tol ? [...simplify(p.slice(0, k + 1), tol).slice(0, -1), ...simplify(p.slice(k), tol)] : [a, b]
}

export function niceStep(range: number, target: number) {
  const r = range / target, p = 10 ** Math.floor(Math.log10(r)), f = r / p
  return p * (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10)
}
export const fmt = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : String(+v.toFixed(2)))

export const OFF_MAP = -12000   // heights below this mark points outside the world map
/** Terrain elevation in km. */
export function elevation(t: Terrain, e: number, n: number) {
  const x = Math.max(0, Math.min(t.mid.nx - 1.001, (e - BOUNDS.e0) / t.mid.step)), y = Math.max(0, Math.min(t.mid.ny - 1.001, (n - BOUNDS.n0) / t.mid.step))
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j, w = t.mid.nx, a = (k: number) => t.mid.data[k] < OFF_MAP ? 0 : t.mid.data[k]
  return ((a(j * w + i) * (1 - fx) + a(j * w + i + 1) * fx) * (1 - fy) + (a((j + 1) * w + i) * (1 - fx) + a((j + 1) * w + i + 1) * fx) * fy) / 1000
}
