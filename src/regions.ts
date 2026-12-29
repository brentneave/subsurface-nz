import raw from './regions.json'

export interface Region {
  name: string; crs: string; grid: string; bounds: number[]; coarse: number; mid: number; tiles: boolean
  origin?: number[]; home?: { e: number; n: number; size: number; depth: number; ve: number }; places?: [string, number, number, number][]
}
export type RegionId = keyof typeof raw
export const REGIONS = raw as unknown as Record<RegionId, Region>
const asked = new URLSearchParams(location.search).get('region') ?? 'nz'
/** One region is shown per page load, from ?region= in the address. Each has its own projection, data and layers. */
export const REGION_ID: RegionId = Object.hasOwn(raw, asked) ? asked as RegionId : 'nz'
export const REGION = REGIONS[REGION_ID]
export const IS_WORLD = REGION_ID === 'world'
export function openRegion(id: RegionId) {
  const u = new URL(location.href)
  if (id === 'nz') u.searchParams.delete('region'); else u.searchParams.set('region', id)
  location.assign(u)
}
