import * as THREE from 'three'
import maps from './colormaps.json'
import type { Layer } from './catalog'
import type { Part } from './data'

export type Ramp = keyof typeof maps
const n = (h: string, i: number) => parseInt(h.slice(i * 2, i * 2 + 2), 16)
export function ramp(name: Ramp, t: number): [number, number, number] {
  const i = Math.max(0, Math.min(255, Math.round(t * 255))), h = maps[name]
  return [n(h, i * 3), n(h, i * 3 + 1), n(h, i * 3 + 2)]
}
export const css = (c: number[]) => `rgb(${c.join(',')})`
/** Position of a value on a layer's colour scale, 0 to 1. */
export function scaleT(l: Layer, v: number) {
  const s = l.scale!; const f = s.log ? Math.log10 : (x: number) => x
  const t = (f(v) - f(s.min)) / (f(s.max) - f(s.min)), c = Math.max(0, Math.min(1, t))
  const [a, b] = s.trim ?? [0, 1]
  return a + (b - a) * c
}
export const valueColor = (l: Layer, v: number) => ramp(l.scale!.ramp, scaleT(l, v))
export const NONE: [number, number, number] = [128, 132, 136]
export const faultColor = (l: Layer, p: Part) => (p.slip ? valueColor(l, p.slip) : NONE)
export const unitColor = (l: Layer, i: number): [number, number, number] => ramp('batlow', 1 - (i + 0.35) / l.units!.length * 0.95)

/** 256-entry lookup: voxel byte -> colour. */
export function volumeLut(l: Layer, vmin: number, vmax: number) {
  const d = new Uint8Array(1024)
  for (let i = 0; i < 256; i++) d.set([...(l.units ? (i && i <= l.units.length ? unitColor(l, i - 1) : NONE) : valueColor(l, vmin + (Math.max(0, i - 1) / 254) * (vmax - vmin))), 255], i * 4)
  const t = new THREE.DataTexture(d, 256, 1); t.needsUpdate = true
  return t
}
