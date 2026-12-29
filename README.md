# Subsurface NZ

Interactive 3D web maps of open fault and subsurface data: New Zealand in most detail, plus California, southeast Spain, central Italy and a world map of active faults. Choose a region at the top, or link to one with `?region=california`, `spain`, `italy` or `world`. React, TypeScript, Vite, Radix Themes and Three.js (react-three-fiber).

```sh
npm ci && npm run dev          # viewer

# Rebuild public/data (about 5.5 GB of downloads, 9 GB on disk)
pip install -r pipeline/requirements.txt
cd pipeline
python download.py             # lists two GNS files to download in a browser
python terrain.py && python velocity.py && python faults.py && python simulation.py && python past.py && python geology.py && python colormaps.py
python regions.py && python terrain_regions.py && python simulation_regions.py && python cfm_california.py && python world_faults.py && python paleo.py   # the other regions
python check_meshes.py         # distance between original and simplified surfaces

# Browser checks: screenshots, tapping data, dragging a section, playing the simulation
npm run build && npx vite preview --port 4179 &
node tests/shots.cjs           # needs Playwright
```

Raw downloads go to `raw/` (git-ignored; override with `SUBSURFACE_RAW`). Each region has its own projection, set in `pipeline/regions.py` (New Zealand is NZTM2000, EPSG:2193), with elevation in metres relative to mean sea level.
Sources, licences, processing and limitations for each dataset are in `src/catalog.ts` and `src/catalog-regions.ts` and shown in the app.

Every push to `main` deploys the site through `.github/workflows/deploy.yml`. In the repository settings, set Pages → Source to "GitHub Actions" first.

`public/data/world/faults.*` is derived from the GEM Global Active Faults Database and shared under CC BY-SA 4.0. Fault names in `public/data/california` come from the same database.

Not included: the Parihaka, Kerry and Opunake seismic volumes (their public bucket now refuses access) and the NZ3D Hikurangi volumes (their download needs a form).
