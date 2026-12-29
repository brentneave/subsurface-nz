import type { Info, Layer, Scale } from './catalog'

const CC4 = 'https://creativecommons.org/licenses/by/4.0/'
const slipRate: Scale = { label: 'Slip rate', unit: 'mm/yr', ramp: 'lajolla', min: 0.05, max: 30, ticks: [0.1, 1, 10], log: true, trim: [0.3, 0.97], none: 'Not given' }
const builtUp = (max: number, min = 1): Scale => ({ label: 'Slip built up since year 0', unit: 'm', ramp: 'lajolla', min, max, ticks: [min, 1, 10, 100, 400].filter((t, i, a) => t <= max && a.indexOf(t) === i), log: true, trim: [0.3, 0.97], none: 'No rupture yet' })
const terrain = (region: Layer['region'], opacity: number, resolution: string, processing: string): Layer => ({
  region, id: 'terrain', name: 'Land and sea floor', group: 'Surface', kind: 'terrain', on: true, opacity, rank: 0,
  info: {
    what: 'Height of the land and depth of the sea floor. It is drawn see-through so the data beneath stays visible.',
    source: 'GEBCO_2026 Grid, a global terrain model from the General Bathymetric Chart of the Oceans.', date: '2026 release', resolution, processing,
    limitations: 'Averaging lowers sharp peaks. Much of the deep sea floor is estimated from satellite gravity, not measured by ship. Not for navigation.',
    licence: 'Public domain, attribution requested', licenceUrl: 'https://www.gebco.net/data-products/gridded-bathymetry-data',
    attribution: 'GEBCO Bathymetric Compilation Group 2026 (2026). The GEBCO_2026 Grid. NERC EDS British Oceanographic Data Centre NOC. doi:10.5285/4f68d5c7-45eb-f999-e063-7086abc036fa',
    url: 'https://www.gebco.net/data-products/gridded-bathymetry-data',
  },
})
const detailed = 'Source grid 15 arc-seconds (about 460 m north to south). Drawn at 500 m close up, 1 km and 4 km further out.'
const faults = (region: Layer['region'], name: string, info: Info, home: Layer['home'], extra: Partial<Layer> = {}): Layer =>
  ({ region, id: 'cfm', name, group: 'Crust and mantle', kind: 'data', on: true, opacity: 0.7, rank: 2, mesh: `${region}/faults`, scale: slipRate, home, info, ...extra })
const sim = (region: Layer['region'], scale: Scale, play: NonNullable<Layer['play']>, home: Layer['home'], info: Info): Layer =>
  ({ region, id: 'sim', name: 'Simulated earthquakes', group: 'Through time', kind: 'time', on: false, opacity: 0.8, rank: 3, simulation: `${region}/simulation`, scale, play, home, info })

const MILNER = 'Shaw, B. E., Milner, K. R. (2021). RSQSim Simulated Earthquake Catalog 4983, California, UCERF3 Fault System, 715kyr. Zenodo. doi:10.5281/zenodo.5542222. Described in Milner, K. R. and others (2021). Bulletin of the Seismological Society of America 111(2), 898–915. doi:10.1785/0120200216.'
const BETICS = 'Gómez-Novell, O., Visini, F., Pace, B., Álvarez Gómez, J. A., Herrero-Barbero, P. (2024). Data for “A benchmarking method to rank the performance of physics-based earthquake simulations”. Zenodo. doi:10.5281/zenodo.11108875. Simulations from Herrero-Barbero and others (2021).'
const VETTORE = 'Gómez-Novell, O., Visini, F., Álvarez-Gómez, J. A., Pace, B., García-Mayordomo, J. (2025). RSQSim catalogues for the Monte Vettore Fault System (Central Italy). Zenodo. doi:10.5281/zenodo.17423514.'
const GEM = 'Styron, R., Pagani, M. (2020). The GEM Global Active Faults Database. Earthquake Spectra 36(1_suppl), 160–180. doi:10.1177/8755293020944182.'
const QUAKERATES = 'Griffin, J. (2024). QuakeRates v1.1.0. Zenodo. doi:10.5281/zenodo.4131308. Griffin, J. D., Stirling, M. W., Wang, T. (2020). Periodicity and Clustering in the Long-Term Earthquake Record. Geophysical Research Letters 47. doi:10.1029/2020GL089272.'
const past = (region: Layer['region'], count: string, limits: string): Layer => ({
  region, id: 'past', name: 'Dated earthquakes', group: 'Through time', kind: 'time', on: false, opacity: 1, rank: 3,
  info: {
    what: 'Earthquakes over the past 20,000 years that geologists have dated, fault by fault, mostly by digging trenches across faults or coring lake and sea-floor mud. Marks swell when an earthquake happens, then stay as fainter marks.',
    source: 'QuakeRates, a collection of published long earthquake records for single faults.', date: 'Version 1.1.0, published 15 January 2024',
    resolution: `${count} Each date carries its published 95% range, from a year or less to several thousand years.`,
    processing: 'Dates and ranges read following QuakeRates’ own conventions, except that ages from Nicol and others (2016) are counted back from 2010, which puts their three exactly dated earthquakes on the known 1848, 1855 and 1987 events. Ranges are centred on their middle. Each earthquake is drawn at the study site, not at its epicentre. The slider is not evenly spaced: time slows towards today.',
    limitations: `Only faults with at least five dated earthquakes, a stated position and published dates are included, so most active faults are missing and empty areas are not quiet areas. ${limits}Magnitudes are not given. Neighbouring sites can record the same earthquake, so marks are not a count of earthquakes.`,
    licence: 'CC BY 4.0', licenceUrl: CC4, attribution: `${QUAKERATES} Modified: selected, converted and renamed.`, url: 'https://zenodo.org/records/4131308',
  },
})

const CA = { e: 90, n: -130, size: 900, depth: 30, ve: 3 }, ES = { e: 585, n: 4125, size: 280, depth: 15, ve: 2 }, IT = { e: 349, n: 4748, size: 45, depth: 12, ve: 1 }
export const REGION_LAYERS: Layer[] = [
  terrain('california', 0.3, detailed, 'Cropped and resampled to California Albers (EPSG:3310). Smoothed for the coarser versions. Checked against the positions of Mt Whitney and Mt Shasta.'),
  faults('california', 'Fault surfaces', {
    what: 'The faults used in California’s official earthquake forecast, UCERF3, as 3D surfaces. Colour shows the long-term slip rate used in the simulation.',
    source: 'Fault geometry of RSQSim catalogue 4983, built on the UCERF3 fault system.', date: 'Published 30 September 2021',
    resolution: '265,000 triangular patches about 1–2 km across, simplified for this layer.', processing: 'Converted from UTM zone 11 to California Albers. The file has no fault names, so each patch takes the name of the nearest UCERF3 fault in the GEM Global Active Faults Database. Patches more than 6 km from any (8% of them) are left unnamed.',
    limitations: 'Smooth, generalised shapes, mostly projected down from the surface. Names near junctions can be those of a neighbouring fault. The range shown with a slip rate is its variation along the fault, not its uncertainty.',
    licence: 'CC BY 4.0; fault names CC BY-SA 4.0', licenceUrl: CC4, attribution: `${MILNER} Names: ${GEM} Modified: simplified and named.`, url: 'https://zenodo.org/records/5542222',
  }, CA),
  faults('california', 'Community fault model', {
    what: '556 fault surfaces mapped in more detail, using earthquake locations, seismic surveys and wells as well as surface traces. Slip rates are not part of this model, so the surfaces are grey.',
    source: 'Statewide California Earthquake Center (SCEC) Community Fault Model 7.0, preferred set.', date: 'Published 4 September 2024',
    resolution: 'Triangulated surfaces with a spacing of about 2 km.', processing: 'Converted from UTM zone 11 (NAD27) to California Albers and simplified from 303,000 to 107,000 triangles.',
    limitations: 'The faults of central and northern California are preliminary and were still to be evaluated by the community. Not for site-specific use.',
    licence: 'BSD 3-Clause', licenceUrl: 'https://opensource.org/license/bsd-3-clause', attribution: 'Plesch, A., Marshall, S., Shaw, J. (2024). SCEC Community Fault Model (CFM) 7.0. Zenodo. doi:10.5281/zenodo.13685611. Plesch, A. and others (2007). Bulletin of the Seismological Society of America 97, 1793–1802. Modified: simplified.', url: 'https://zenodo.org/records/13685611',
  }, CA, { id: 'cfm7', mesh: 'california/cfm', scale: undefined, on: false, opacity: 0.6 }),
  past('california', '179 earthquakes on 24 faults or fault sections in this map, including some in Nevada, Utah and offshore Oregon.', ''),
  sim('california', builtUp(400), { large: 7.5, jump: 7.8, flash: 100 }, CA, {
    what: 'How California’s faults could rupture over 10,000 years, from a physics-based computer model. Each simulated earthquake of magnitude 6.5 or more lights up the part of the fault that moved. It shows how the faults can behave, not when any fault will break.',
    source: 'RSQSim catalogue 4983 on the UCERF3 fault system.', date: 'Published 30 September 2021', resolution: '265,000 triangular fault patches, about 1–2 km across. Years are model years and do not match calendar dates.',
    processing: 'Years 300,000 to 310,000 of a run of about 779,000 years. Limited to earthquakes of magnitude 6.5 or more. Slip rounded to the nearest 10 cm.',
    limitations: 'A model, not a record or a forecast. Smaller earthquakes and slow slip are left out, so faults that mostly break in smaller earthquakes, such as the southern Hayward Fault, show much less slip than their long-term rate.',
    licence: 'CC BY 4.0; fault names CC BY-SA 4.0', licenceUrl: CC4, attribution: `${MILNER} Names: ${GEM} Modified: 10,000-year window, magnitude 6.5 and above, rounded and named.`, url: 'https://zenodo.org/records/5542222',
  }),
  terrain('spain', 0.3, detailed, 'Cropped and resampled to UTM zone 30N (EPSG:25830). Smoothed for the coarser versions. Checked against the position of Mulhacén.'),
  faults('spain', 'Fault surfaces', {
    what: 'The six main faults of the Eastern Betic Shear Zone, from Alicante to the sea south of Almería. Colour shows the long-term slip rate used in the simulation.',
    source: 'Fault model of the Eastern Betic Shear Zone RSQSim simulations.', date: 'Published 3 May 2024', resolution: '11,764 triangular patches about 1 km across, simplified for this layer.',
    processing: 'Used in UTM zone 30N as supplied. The 16 segments are grouped into their six faults.', limitations: 'Smooth, generalised shapes. Other active faults in the region are not included. The range shown with a slip rate is its variation along the fault, not its uncertainty.',
    licence: 'CC BY 4.0', licenceUrl: CC4, attribution: `${BETICS} Modified: simplified.`, url: 'https://zenodo.org/records/11108875',
  }, ES),
  sim('spain', builtUp(100, 0.1), { large: 6.5, jump: 7, flash: 500 }, ES, {
    what: 'How the faults of southeast Spain could rupture over 50,000 years, from a physics-based computer model. These faults move slowly, so the window is longer than New Zealand’s. Each simulated earthquake of magnitude 5.5 or more lights up the part of the fault that moved.',
    source: 'RSQSim catalogue 21 of the Eastern Betic Shear Zone, the best ranked of 11 in the authors’ comparison with observations.', date: 'Published 3 May 2024',
    resolution: '11,764 triangular fault patches, about 1 km across. Years are model years and do not match calendar dates.', processing: 'Years 10,000 to 60,000 of a 100,000-year run, so the start-up of the model is left out. Limited to magnitude 5.5 or more. Slip rounded to the nearest 5 cm.',
    limitations: 'A model, not a record or a forecast. Smaller earthquakes are left out. That matters most on the Palomares and Bajo Segura faults, where they carry most of the slip.',
    licence: 'CC BY 4.0', licenceUrl: CC4, attribution: `${BETICS} Modified: 50,000-year window, magnitude 5.5 and above, rounded.`, url: 'https://zenodo.org/records/11108875',
  }),
  terrain('italy', 0.3, detailed, 'Cropped and resampled to UTM zone 33N (EPSG:32633). Smoothed for the coarser versions. Checked against the positions of Gran Sasso and Monte Vettore.'),
  faults('italy', 'Fault surfaces', {
    what: 'The Monte Vettore fault system in the central Apennines, which broke in the magnitude 6.5 earthquake of October 2016. Colour shows the long-term slip rate used in the simulation.',
    source: 'Fault model “L1” of the Monte Vettore RSQSim simulations: four strands that join and flatten below 7 km, following the mapped trace.', date: 'Published 23 October 2025',
    resolution: '12,629 triangular patches about 300 m across, simplified for this layer.', processing: 'Used in UTM zone 33N as supplied. The deeper parts are grouped with the strands above them.',
    limitations: 'One of 12 geometries the authors tested. This is one fault system about 30 km long. The many other active faults of the Apennines are not included.',
    licence: 'CC BY 4.0', licenceUrl: CC4, attribution: `${VETTORE} Modified: simplified.`, url: 'https://zenodo.org/records/17423514',
  }, IT),
  sim('italy', builtUp(100, 0.1), { large: 6, jump: 6.3, flash: 500 }, IT, {
    what: 'How the Monte Vettore fault system could rupture over 50,000 years, from a physics-based computer model. Each simulated earthquake of magnitude 5.5 or more lights up the part of the fault that moved.',
    source: 'RSQSim catalogue for fault model “L1” of the Monte Vettore fault system.', date: 'Published 23 October 2025', resolution: '12,629 triangular fault patches, about 300 m across. Years are model years and do not match calendar dates.',
    processing: 'Years 50,000 to 100,000 of the run, the part the authors analysed. Limited to magnitude 5.5 or more. Slip rounded to the nearest 2 cm.',
    limitations: 'A model, not a record or a forecast. Smaller earthquakes are left out. The largest simulated earthquake is about magnitude 6.5, because only this fault system is included. About 3% of the patches never slip in the model and stay grey.',
    licence: 'CC BY 4.0', licenceUrl: CC4, attribution: `${VETTORE} Modified: 50,000-year window, magnitude 5.5 and above, rounded.`, url: 'https://zenodo.org/records/17423514',
  }),
  terrain('world', 0.8, 'Source grid 15 arc-seconds. Drawn at 10 km.', 'Averaged and resampled to the Equal Earth projection centred on 150° E (EPSG:8859), which keeps areas true but stretches shapes near the edges.'),
  faults('world', 'Active faults', {
    what: 'Active faults and plate boundaries around the world, drawn as lines with surfaces below. Colour shows the slip rate. For plate boundaries this is how fast the plates move past each other.',
    source: 'Global Earthquake Model (GEM) Global Active Faults Database, harmonised version.', date: 'Read 29 December 2026',
    resolution: '13,696 fault traces compiled from about 20 regional datasets, so detail varies from place to place.', processing: 'Traces simplified to within 2 km and extended down their dip. Where the database gives no dip (60% of traces) the surface is drawn vertical, and where it gives no depth (76%) it is drawn 15 km deep.',
    limitations: 'Coverage is uneven: the database lists gaps including Canada, Madagascar and the Malay Archipelago, so an empty area may only be unmapped. Shapes at depth are simple extensions of the trace, not imaged. About a quarter of the faults have no slip rate and are grey.',
    licence: 'CC BY-SA 4.0', licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0/', attribution: `${GEM} Modified: simplified and extended to depth. The converted file is shared under the same licence.`, url: 'https://github.com/GEMScienceTools/gem-global-active-faults',
  }, undefined, { group: 'Crust', opacity: 0.6, trace: true, scale: { ...slipRate, max: 100, ticks: [0.1, 1, 10, 100] } }),
  past('world', '654 earthquakes on 87 faults or fault sections.', ''),
]
