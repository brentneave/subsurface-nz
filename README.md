# Subsurface NZ

Interactive 3D web map of open subsurface data beneath New Zealand. React, TypeScript, Vite, Radix Themes and Three.js (react-three-fiber).

```sh
npm ci && npm run dev          # viewer
pip install -r pipeline/requirements.txt
cd pipeline && python terrain.py && python colormaps.py   # rebuild public/data
```

Raw downloads go to `raw/` (git-ignored; override with `SUBSURFACE_RAW`). All processed data is NZTM2000 (EPSG:2193), with elevation in metres relative to mean sea level.
Sources, licences, processing and limitations for each dataset are in `src/catalog.ts` and shown in the app.
