import { create } from 'zustand'
import { layerById } from './catalog'
import { loadBin, loadJson } from './data'
import { toX, toZ } from './geo'

export interface SimFault { name: string; p: number; rate: number }   // p: first patch, rate: long-term slip in mm/yr
export type SimEvent = [year: number, magnitude: number, first: number, count: number]
interface Meta { nv: number; nt: number; n: number; lo: number[]; hi: number[]; span: number; step: number; faults: SimFault[]; events: SimEvent[] }
export interface Sim extends Meta { pos: Float32Array; patch: Int32Array; slip: Uint8Array }

/** Undo the byte planes and differences written by pipeline/simulation.py. */
function ints(b: Uint8Array, off: number, n: number) {
  const a = new Int32Array(n)
  for (let i = 0, s = 0; i < n; i++) { s += b[off + i] | (b[off + n + i] << 8) | (b[off + 2 * n + i] << 16) | (b[off + 3 * n + i] << 24); a[i] = s }
  return a
}
export async function loadSim(path: string): Promise<Sim> {
  const [m, g, e] = await Promise.all([loadJson<Meta>(path + '/simulation.json'), loadBin(path + '/patches.bin'), loadBin(path + '/events.bin')])
  const b = new Uint8Array(g), nq = m.nv * 3, idx = ints(b, nq * 2, m.nt * 3), pos = new Float32Array(m.nt * 9)
  const at = (i: number, k: number) => m.lo[k] + ((b[i * 3 + k] | (b[nq + i * 3 + k] << 8)) / 65535) * (m.hi[k] - m.lo[k])
  // One corner per triangle vertex, so the shader can tell which patch it is drawing.
  for (let i = 0; i < idx.length; i++) { pos[i * 3] = toX(at(idx[i], 0)); pos[i * 3 + 1] = at(idx[i], 2); pos[i * 3 + 2] = toZ(at(idx[i], 1)) }
  const s = new Uint8Array(e)
  return { ...m, pos, patch: ints(s, 0, m.n), slip: s.subarray(m.n * 4) }
}

export const faultOf = (s: Sim, patch: number) => { let a = 0, b = s.faults.length - 1; while (a < b) { const c = (a + b + 1) >> 1; if (s.faults[c].p <= patch) a = c; else b = c - 1 } return s.faults[a] }
/** The fault that carries most of an event. */
export function mainFault(s: Sim, e: SimEvent) {
  const n = new Map<SimFault, number>(); let best = faultOf(s, s.patch[e[2]])
  for (let i = e[2]; i < e[2] + e[3]; i++) { const f = faultOf(s, s.patch[i]), k = (n.get(f) ?? 0) + 1; n.set(f, k); if (k > (n.get(best) ?? 0)) best = f }
  return best
}
/** Number of events up to and including a year. */
export function eventsBy(s: Sim, year: number) { let a = 0, b = s.events.length; while (a < b) { const c = (a + b) >> 1; if (s.events[c][0] <= year) a = c + 1; else b = c } return a }

/** Total slip (m) and year of the last rupture for every patch. Moving back in time replays from the start. */
export class SlipState {
  data: Float32Array; done = 0
  constructor(private s: Sim, size: number) { this.data = new Float32Array(size * 2); this.reset() }
  private reset() { for (let i = 0; i < this.data.length; i += 2) { this.data[i] = 0; this.data[i + 1] = -1e6 } this.done = 0 }
  /** Returns whether anything changed. */
  to(year: number) {
    const { s, data } = this, n = eventsBy(s, year)
    if (n === this.done) return false
    if (n < this.done) this.reset()
    for (; this.done < n; this.done++) {
      const [y, , a, c] = s.events[this.done]
      for (let i = a; i < a + c; i++) { const p = s.patch[i] * 2; data[p] += s.slip[i] * s.step; data[p + 1] = y }
    }
    return true
  }
}

/** Magnitudes of interest for this region's simulation, and how long a rupture stays highlighted. */
export const PLAY = layerById('sim')?.play ?? { large: 7.5, jump: 8, flash: 100 }
export const FLASH = PLAY.flash   // years
export const FLASH_COLOR: [number, number, number] = [232, 72, 255]   // away from both the slip and the velocity scales
export const YEARS_PER_SECOND = PLAY.flash
/** Kept apart from the main store: it changes on every frame while playing. */
export const useTime = create<{ year: number; past: number; playing: boolean; sim: Sim | null }>(() => ({ year: 25 * PLAY.flash, past: 0, playing: false, sim: null }))
