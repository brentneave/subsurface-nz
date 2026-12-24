export interface Info {
  what: string; source: string; date: string; resolution: string; processing: string
  limitations: string; licence: string; licenceUrl?: string; attribution: string; url: string
}
export interface Layer {
  id: string; name: string; group: string; kind: 'terrain' | 'volume' | 'mesh'
  on: boolean; opacity: number; sliceDepth?: number; info: Info
}
export const LAYERS: Layer[] = [
  {
    id: 'terrain', name: 'Land and sea floor', group: 'Surface', kind: 'terrain', on: true, opacity: 0.5,
    info: {
      what: 'Height of the land and depth of the sea floor. It is drawn see-through so the data beneath stays visible.',
      source: 'Terrain Tiles on AWS (Tilezen/Mapzen). In New Zealand these combine the LINZ 8 m elevation model and SRTM/GMTED2010 on land with NOAA ETOPO1 at sea.',
      date: 'Tiles compiled 2016–2017; LINZ model 2012; ETOPO1 2009',
      resolution: '500 m grid close up, 1 km and 4 km further out. The sea-floor source is about 1.8 km (1 arc-minute).',
      processing: 'Zoom-9 tiles decoded, smoothed to avoid aliasing and resampled to NZTM2000 (EPSG:2193). 3,966 faulty source pixels (0.008%), mostly one bad row near Great Barrier Island, were replaced with the median of their neighbours.',
      limitations: 'Peaks are lowered by averaging: Aoraki / Mt Cook reads 3,435 m, not 3,724 m. Fine sea-floor detail is missing. Not for navigation.',
      licence: 'LINZ data CC BY 3.0 NZ; ETOPO1, SRTM and GMTED2010 public domain', licenceUrl: 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md',
      attribution: 'Copyright 2011 Crown copyright (c) Land Information New Zealand and the New Zealand Government. ETOPO1: DOC/NOAA/NESDIS/NCEI. SRTM and GMTED2010 courtesy of the U.S. Geological Survey. Tiles by Mapzen.',
      url: 'https://registry.opendata.aws/terrain-tiles/',
    },
  },
]
export const layerById = (id: string) => LAYERS.find(l => l.id === id)!
