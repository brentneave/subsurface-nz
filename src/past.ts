import nz from './past.json'
import paleo from './paleo.json'
import { REGION_ID } from './regions'
import type { P2 } from './geo'

export interface PastEvent { kind: string; age: number; name: string; at: number[]; mag?: number; pm?: number; volcano?: string; ref?: string }
/** Oldest first. Ages are years before 1950, as in radiocarbon dating, so 2016 is -66. */
export const EVENTS: PastEvent[] = REGION_ID === 'nz' ? [...nz, ...paleo.nz].sort((a, b) => b.age - a.age) : REGION_ID === 'world' || REGION_ID === 'california' ? paleo[REGION_ID] : []
export const at = (e: PastEvent) => e.at as P2
const OLDEST = 20000, NOW = 1950 - new Date().getFullYear()
/** Slider position 0 to 1. Cubic, so the well-recorded last two centuries get a fifth of the track. */
export const ageAt = (p: number) => NOW + (OLDEST - NOW) * (1 - p) ** 3
export const posOf = (age: number) => 1 - Math.cbrt((age - NOW) / (OLDEST - NOW))
export const PAST_SECONDS = 60
/** 1 when an event has just happened, falling to 0. The window widens with age, like the uncertainty of the dates. */
export const recent = (e: PastEvent, age: number) => e.age < age ? 0 : Math.max(0, 1 - (e.age - age) / Math.max(8, age * 0.06))
export const QUAKE: [number, number, number] = [232, 72, 255], ERUPTION: [number, number, number] = [70, 160, 255], DATED: [number, number, number] = [205, 170, 255]
export const colorOf = (e: PastEvent) => e.ref ? DATED : e.kind === 'quake' ? QUAKE : ERUPTION
export const calendar = (age: number) => Math.floor(1950 - age)
/** Rounded years before today, since the stored ages count from 1950. */
const years = (age: number) => { const y = age - NOW, r = y > 3000 ? 50 : 10; return (Math.round(y / r) * r).toLocaleString('en-NZ') }
export const ago = (age: number) => age > 300 ? `${years(age)} years ago` : String(calendar(age))
export const describe = (e: PastEvent) => e.ref ? `${e.name}: earthquake ${e.pm ? e.age > 300 ? `about ${years(e.age)} years ago (± ${e.pm})` : `about ${calendar(e.age)} (± ${e.pm} years)` : `in ${calendar(e.age)}`}, dated by ${e.ref}`
  : e.kind === 'quake' ? `${e.name} earthquake, magnitude ${e.mag!.toFixed(1)}, ${calendar(e.age)}`
  : `${e.name} eruption${e.volcano === e.name ? '' : `, ${e.volcano}`}, ${e.pm ? `about ${years(e.age)} years ago (± ${e.pm})` : calendar(e.age)}`
