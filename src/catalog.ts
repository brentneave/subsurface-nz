import type { Ramp } from './colors'
import { REGION_LAYERS } from './catalog-regions'
import { REGION_ID, type RegionId } from './regions'

export interface Info {
  what: string; source: string; date: string; resolution: string; processing: string
  limitations: string; licence: string; licenceUrl: string; attribution: string; url: string
}
export interface Scale { label: string; unit: string; ramp: Ramp; min: number; max: number; ticks: number[]; log?: boolean; trim?: [number, number]; none?: string }
export interface Layer {
  region?: RegionId       // New Zealand when absent. Ids repeat between regions, since one region is loaded at a time
  id: string; name: string; group: string; kind: 'terrain' | 'data' | 'time'; on: boolean; opacity: number
  rank: number            // finer datasets draw over coarser ones on sections
  simulation?: string     // folder of simulated ruptures, played on the time bar
  play?: { large: number; jump: number; flash: number }   // simulation: magnitudes to report and to jump to, and years a rupture stays highlighted
  trace?: boolean         // also draw the top edge of each surface as a line
  mesh?: string; volume?: string; slice?: number   // slice: starting depth of the horizontal slice, km
  scale?: Scale; units?: string[]
  local?: boolean         // small area: loaded and shown only when zoomed in
  home?: { e: number; n: number; size: number; depth: number; ve: number }   // view for "Zoom to"
  info: Info
}
const CC4 = 'https://creativecommons.org/licenses/by/4.0/'
const NZ_LAYERS: Layer[] = [
  {
    id: 'terrain', name: 'Land and sea floor', group: 'Surface', kind: 'terrain', on: true, opacity: 0.3, rank: 0,
    info: {
      what: 'Height of the land and depth of the sea floor. It is drawn see-through so the data beneath stays visible.',
      source: 'GEBCO_2026 Grid, a global terrain model from the General Bathymetric Chart of the Oceans.', date: '2026 release',
      resolution: 'Source grid 15 arc-seconds (about 460 m north to south). Drawn at 500 m close up, 1 km and 4 km further out.',
      processing: 'Two southern-hemisphere tiles cropped and resampled to NZTM2000 (EPSG:2193). Smoothed for the coarser versions. Checked against the positions of Aoraki / Mt Cook, Mt Ruapehu, Mt Taranaki, Wellington and Auckland.',
      limitations: 'Averaging lowers sharp peaks. Much of the deep sea floor is estimated from satellite gravity, not measured by ship. Not for navigation.',
      licence: 'Public domain, attribution requested', licenceUrl: 'https://www.gebco.net/data-products/gridded-bathymetry-data',
      attribution: 'GEBCO Bathymetric Compilation Group 2026 (2026). The GEBCO_2026 Grid. NERC EDS British Oceanographic Data Centre NOC. doi:10.5285/4f68d5c7-45eb-f999-e063-7086abc036fa',
      url: 'https://www.gebco.net/data-products/gridded-bathymetry-data',
    },
  },
  {
    id: 'vp', name: 'Seismic velocity', group: 'Crust and mantle', kind: 'data', on: true, opacity: 1, rank: 1, volume: 'velocity/vp', slice: 23,
    scale: { label: 'P-wave speed', unit: 'km/s', ramp: 'lapaz', min: 2, max: 9, ticks: [2, 3, 4, 5, 6, 7, 8, 9], trim: [0, 0.94] },
    home: { e: 1650, n: 5400, size: 1100, depth: 100, ve: 4 },
    info: {
      what: 'How fast P-waves from earthquakes travel through the rock. Slower speeds often mean sediment or warm, fractured or fluid-rich rock. Faster speeds mean dense rock, such as the sinking Pacific Plate and the mantle.',
      source: 'New Zealand Wide velocity model 2.3, from local-earthquake tomography (GNS Science and UC Davis).', date: 'Published 21 May 2022; full tables 19 September 2024',
      resolution: 'Model nodes about 7–15 km apart in the centre and 25 km or more at the edges, at 23 depths from above sea level to 370 km.',
      processing: 'The model’s rotated Transverse Mercator grid was converted to NZTM2000 and interpolated linearly to 5 km cells, keeping its depth nodes. It reproduces the authors’ listed node positions to within 0.3 km. Cells with a spread function of 4 or more are hidden because earthquakes barely sample them.',
      limitations: 'A smoothed picture: features smaller than the node spacing are not real detail. The authors’ readme describes the spread-function limit the other way round (“SF<4 … little information”), but the values are lowest where stations are dense, so low values are treated as well resolved.',
      licence: 'CC BY 4.0', licenceUrl: CC4,
      attribution: 'Eberhart-Phillips, D., Bannister, S., Reyners, M., Bourguignon, S. New Zealand Wide model 2.3 seismic velocity model for New Zealand. Zenodo. doi:10.5281/zenodo.6568301. Modified: resampled and masked.',
      url: 'https://zenodo.org/records/6568301',
    },
  },
  {
    id: 'cfm', name: 'Fault surfaces', group: 'Crust and mantle', kind: 'data', on: true, opacity: 0.55, rank: 2, mesh: 'faults/cfm',
    scale: { label: 'Slip rate', unit: 'mm/yr', ramp: 'lajolla', min: 0.05, max: 30, ticks: [0.1, 1, 10], log: true, trim: [0.3, 0.97], none: 'Not given' },
    home: { e: 1720, n: 5420, size: 420, depth: 30, ve: 2 },
    info: {
      what: '880 fault zones as 3D surfaces, including the Alpine Fault and the Hikurangi and Puysegur subduction interfaces. Colour shows the preferred long-term slip rate.',
      source: 'New Zealand Community Fault Model v1.0, GNS Science Report 2021/57.', date: 'Published May 2022',
      resolution: 'Generalised fault zones for regional and national use, extended down-dip to an estimated maximum rupture depth.',
      processing: 'GOCAD surfaces (already NZTM2000) simplified from 1.46 million to 330,000 triangles. In a sample of faults the simplified surfaces typically stay within 30 m of the originals. Attributes joined by name from the GNS table.',
      limitations: 'Shapes at depth are mostly projected from surface traces, not imaged. Surfaces stop at sea level, not at the ground. 149 faults have no slip rate in the table and are grey, including the Hikurangi interface, where the rate varies along its length. Not for site-specific use.',
      licence: 'CC BY 4.0', licenceUrl: CC4,
      attribution: '(C) GNS Science. Seebeck H, Van Dissen R, Litchfield N, et al. 2022. New Zealand Community Fault Model – version 1.0. Lower Hutt (NZ): GNS Science. 96 p. (GNS Science report; 2021/57). doi:10.21420/GA7S-BS61. Modified: simplified.',
      url: 'https://www.gns.cri.nz/data-and-resources/new-zealand-community-fault-model/',
    },
  },
  {
    id: 'past', name: 'Past quakes and eruptions', group: 'Through time', kind: 'time', on: false, opacity: 1, rank: 3,
    info: {
      what: 'Large earthquakes recorded since 1848, earlier ones that geologists have dated on 19 faults or fault sections, and well-dated eruptions, over the past 20,000 years. Marks swell when an event happens, then stay as fainter marks. Balls are earthquakes and cones are eruptions. Recorded earthquakes are larger for greater magnitude.',
      source: 'Recorded earthquakes: the list of earthquakes in New Zealand on Wikipedia. Dated earthquakes: QuakeRates v1.1.0, a collection of published records for single faults. Eruptions: ages from Lowe and others (2013), with Tūhua from Hopkins and others (2021).', date: 'Compiled 29 December 2026',
      resolution: '31 recorded earthquakes of magnitude 7 or more, 128 dated earthquakes and 20 eruptions. Dated earthquakes carry a 95% range, from tens of years to several thousand. Eruption ages carry a 95% range of 10 to 462 years.',
      processing: 'Moment magnitudes used where the list gives them. Positions converted to NZTM2000 and drawn at the surface, not at depth. Dated earthquakes are drawn at the study site, without a magnitude, and left out where they match a recorded one. Ages from Nicol and others (2016) are counted back from 2010, which puts their three exactly dated earthquakes on the known 1848, 1855 and 1987 events. The slider is not evenly spaced: time slows towards today.',
      limitations: 'Only 19 faults or fault sections have dated earthquakes here, so quiet years and empty areas may only be unstudied. Two sites can record the same earthquake. Older positions can be tens of kilometres out. Only widespread, well-dated ash layers are included, so many smaller eruptions are missing. Cone size does not show eruption size.',
      licence: 'Dated earthquakes CC BY 4.0. Other facts compiled from the sources named; Wikipedia text is CC BY-SA 4.0', licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
      attribution: 'Griffin, J. (2024). QuakeRates v1.1.0. Zenodo. doi:10.5281/zenodo.4131308. Modified: selected, converted and renamed. Wikipedia contributors, List of earthquakes in New Zealand. Lowe DJ and others (2013), Quaternary Science Reviews, doi:10.1016/j.quascirev.2012.11.022. Hopkins JL and others (2021), Geochronology 3, 465–504, doi:10.5194/gchron-3-465-2021.',
      url: 'https://en.wikipedia.org/wiki/List_of_earthquakes_in_New_Zealand',
    },
  },
  {
    id: 'sim', name: 'Simulated earthquakes', group: 'Through time', kind: 'time', on: false, opacity: 0.8, rank: 3, simulation: 'simulation', play: { large: 7.5, jump: 8, flash: 100 },
    scale: { label: 'Slip built up since year 0', unit: 'm', ramp: 'lajolla', min: 1, max: 400, ticks: [1, 10, 100, 400], log: true, trim: [0.3, 0.97], none: 'No rupture yet' },
    home: { e: 1720, n: 5420, size: 420, depth: 30, ve: 2 },
    info: {
      what: 'How New Zealand’s faults could rupture over 10,000 years, from a physics-based computer model. Each simulated earthquake of magnitude 7 or more lights up the part of the fault that moved. It shows how the faults can behave, not when any fault will break.',
      source: 'An RSQSim synthetic earthquake catalogue for Aotearoa New Zealand, based on the New Zealand Community Fault Model.', date: 'Published 25 June 2025',
      resolution: '258,900 triangular fault patches, mostly 1–3 km across. Years are model years and do not match calendar dates.',
      processing: 'Years 50,000 to 60,000 of the 100,000-year run, so the start-up of the model is left out. Limited to earthquakes of magnitude 7 or more and to patches inside this map. Slip rounded to the nearest 15 cm. Fault names matched to the Community Fault Model.',
      limitations: 'A model, not a record or a forecast. Smaller earthquakes and slow slip are left out, so the slip shown is a little below the long-term total. Large subduction earthquakes can continue north of the map. The dataset does not yet have a published description of its methods. In the full run the southern Alpine Fault ruptures about every 260 years at Hokuri Creek, where the geological record gives 291 ± 23 years.',
      licence: 'CC BY 4.0', licenceUrl: CC4,
      attribution: 'Howell, A., Penney, C., McLennan, T., Seebeck, H., Liao, Y.-W. M., Williams, C., Fry, B., Nicol, A. (2025). An RSQSim Synthetic Earthquake Catalogue for Aotearoa New Zealand based on the New Zealand Community Fault Model. Zenodo. doi:10.5281/zenodo.15734819. Modified: 10,000-year window, magnitude 7 and above, clipped and rounded.',
      url: 'https://zenodo.org/records/15734819',
    },
  },
  {
    id: 'pukekohe', name: 'Pukekohe geology', group: 'Local geology', kind: 'data', on: true, opacity: 1, rank: 4, local: true, mesh: 'geology/pukekohe',
    units: ['Undifferentiated Kaihu Group', 'South Auckland Volcanic Field', 'Takaanini Formation', 'Ōtāhuhu Member', 'Māui Supergroup', 'Te Kuiti Group', 'Murihiku and Dun Mountain–Maitai terranes', 'Waipapa Group'],
    home: { e: 1765.75, n: 5887.25, size: 40, depth: 1.5, ve: 5 },
    info: {
      what: 'A block of ground 32 by 25 km south of Auckland, from young sediment and volcanic rock down to the old, faulted basement.',
      source: '3D geological model of the Pukekohe area, GNS Science Geological Map 12a.', date: '2022 (model October 2021)',
      resolution: 'Triangulated unit volumes. Sections here use 125 m by 125 m by 10 m cells.',
      processing: 'Closed GOCAD unit volumes (already NZTM2000) simplified from 336,000 to 70,000 triangles for the 3D view, typically within 5 m of the originals. Section fills come from the full-detail volumes. Thin layers may show small gaps in the 3D view.',
      limitations: 'A generalised interpretation between sparse boreholes. The base at 1.5 km is the edge of the model, not a geological boundary. Not for site-specific use.',
      licence: 'CC BY 4.0', licenceUrl: CC4,
      attribution: '(C) GNS Science 2022. Jones KE, Strogen DP, Hill MP. 2022. 3D geological model of the Pukekohe area [digital data]. Lower Hutt (NZ): GNS Science. (GNS Science geological map; 12a). doi:10.21420/PDRP-WS09. Modified: simplified and gridded.',
      url: 'https://doi.org/10.21420/PDRP-WS09',
    },
  },
  {
    id: 'napier', name: 'Napier–Hastings geology', group: 'Local geology', kind: 'data', on: true, opacity: 1, rank: 4, local: true, mesh: 'geology/napier',
    units: ['Heretaunga Formation', 'Maraekakaho Formation', 'Early to Middle Pleistocene', 'Paleocene to Early Pleistocene'],
    home: { e: 1929.6, n: 5614.5, size: 50, depth: 0.8, ve: 10 },
    info: {
      what: 'The layers under Napier, Hastings and the Heretaunga Plains, where young river and coastal gravels fill a basin of older rock.',
      source: '3D geological model of the Napier–Hastings urban area, GNS Science Geological Map 7b.', date: '2022',
      resolution: 'Triangulated unit volumes. Sections here use 150 m by 150 m by 8 m cells, so layers thinner than 8 m can break up.',
      processing: 'The four units of the generalised version (already NZTM2000) simplified from 478,000 to 90,000 triangles for the 3D view, typically within 15 m of the originals. Section fills come from the full-detail volumes. The detailed split of the Heretaunga Formation is not shown.',
      limitations: 'A generalised interpretation. The base at 800 m is the edge of the model, not a geological boundary. Not for site-specific use.',
      licence: 'CC BY 4.0', licenceUrl: CC4,
      attribution: '(C) GNS Science 2022. Begg JG, Jones KE, Lee JM, Tschritter C. 2022. 3D geological model of the Napier-Hastings urban area [digital data]. Lower Hutt (NZ): GNS Science. (GNS Science geological map; 7b). doi:10.21420/JJEC-J652. Modified: simplified and gridded.',
      url: 'https://doi.org/10.21420/JJEC-J652',
    },
  },
]
export const LAYERS: Layer[] = [...NZ_LAYERS, ...REGION_LAYERS].filter(l => (l.region ?? 'nz') === REGION_ID)
export const layerById = (id: string) => LAYERS.find(l => l.id === id)
/** Whether a layer is switched on and large enough on screen to be drawn. */
export const isVisible = (l: Layer, on: boolean, viewRadiusKm: number) => on && (!l.local || viewRadiusKm < 260)
