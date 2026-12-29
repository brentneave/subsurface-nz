# Subsurface NZ

Interactive 3D web map of open subsurface data beneath New Zealand. React, TypeScript, Vite, Radix Themes and Three.js (react-three-fiber).

```sh
npm ci && npm run dev          # viewer

# Rebuild public/data (about 2.5 GB of downloads)
pip install -r pipeline/requirements.txt
cd pipeline
python download.py             # lists two GNS files to download in a browser
python terrain.py && python velocity.py && python faults.py && python simulation.py && python past.py && python geology.py && python colormaps.py
python check_meshes.py         # distance between original and simplified surfaces

# Browser checks: screenshots, tapping data, dragging a section, playing the simulation
npm run build && npx vite preview --port 4179 &
node tests/shots.cjs           # needs Playwright
```

Raw downloads go to `raw/` (git-ignored; override with `SUBSURFACE_RAW`). All processed data is NZTM2000 (EPSG:2193), with elevation in metres relative to mean sea level.
Sources, licences, processing and limitations for each dataset are in `src/catalog.ts` and shown in the app.

Every push to `main` deploys the site through `.github/workflows/deploy.yml`. In the repository settings, set Pages → Source to "GitHub Actions" first.

Not included: the Parihaka, Kerry and Opunake seismic volumes (their public bucket now refuses access) and the NZ3D Hikurangi volumes (their download needs a form).
