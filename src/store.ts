import { create } from 'zustand'
import { CENTRE, SIZE, type SectionId, type SectionState, type Win } from './geo'
import { REGION } from './regions'
import type { Terrain } from './data'
import { LAYERS } from './catalog'

export type Panel = 'layers' | 'section' | 'legend' | 'view' | null
export interface LayerState { on: boolean; opacity: number; depth: number; slice: boolean }
interface S {
  theme: 'dark' | 'light'; ve: number; depth: number; cut: boolean; win: Win
  layers: Record<string, LayerState>
  sections: Record<SectionId, SectionState>
  profile: SectionId | null; drawing: boolean
  panel: Panel; info: { id: string; reading?: string } | null
  terrain: Terrain | null; busy: Record<string, string>
  fly: { e: number; n: number; size: number; depth: number; ve: number } | null
  set: (p: Partial<S>) => void
  layer: (id: string, p: Partial<LayerState>) => void
  section: (id: SectionId, p: Partial<SectionState>) => void
  status: (id: string, m: string | null) => void
}
const saved = (() => { try { return localStorage.getItem('theme') } catch { return null } })()
export const useStore = create<S>(set => ({
  theme: saved === 'light' ? 'light' : 'dark', ve: REGION.home?.ve ?? 4, depth: REGION.home?.depth || 100, cut: true, win: { ...CENTRE, r: 1000 * SIZE },
  layers: Object.fromEntries(LAYERS.map(l => [l.id, { on: l.on, opacity: l.opacity, depth: l.slice ?? 0, slice: l.slice != null }])),
  sections: {
    ew: { on: !REGION.home, pos: REGION.home?.n ?? 5180, pts: [] }, ns: { on: false, pos: REGION.home?.e ?? 1780, pts: [] }, line: { on: false, pos: 0, pts: [] },
  },
  profile: null, drawing: false, panel: null, info: null, terrain: null, busy: {}, fly: null,
  set: p => set(p),
  layer: (id, p) => set(s => ({ layers: { ...s.layers, [id]: { ...s.layers[id], ...p } } })),
  section: (id, p) => set(s => ({ sections: { ...s.sections, [id]: { ...s.sections[id], ...p } } })),
  status: (id, m) => set(s => { const b = { ...s.busy }; if (m) b[id] = m; else delete b[id]; return { busy: b } }),
}))
