"""Map regions -> src/regions.json, read by the viewer and by the converters.

bounds   e0, e1, n0, n1 in km of the region's own projection; multiples of 100 for regions with detailed terrain tiles
coarse, mid   terrain grid steps in km. `tiles` adds 500 m detail close up.
home     first view: centre, width, depth of interest (all km) and vertical exaggeration
places   labels, given here as lon, lat and priority and written out in km
"""
import json
from pyproj import Transformer
from common import ROOT

REGIONS = {
    "nz": dict(name="New Zealand", crs="EPSG:2193", grid="NZTM", bounds=[900, 2400, 4400, 6300], coarse=4, mid=1, tiles=True, origin=[1650, 5500]),
    "california": dict(name="California", crs="EPSG:3310", grid="California Albers", bounds=[-500, 700, -800, 700], coarse=4, mid=1, tiles=True,
        home=dict(e=90, n=-130, size=900, depth=30, ve=3), places=dict([("San Francisco", (-122.42, 37.77, 3)), ("Los Angeles", (-118.24, 34.05, 3)), ("San Diego", (-117.16, 32.72, 2)),
            ("Sacramento", (-121.49, 38.58, 2)), ("Eureka", (-124.16, 40.80, 2)), ("Fresno", (-119.79, 36.74, 2)), ("Parkfield", (-120.43, 35.90, 1)), ("Santa Barbara", (-119.70, 34.42, 1)),
            ("San Bernardino", (-117.29, 34.11, 1)), ("Las Vegas", (-115.14, 36.17, 1)), ("Tijuana", (-117.04, 32.51, 1))])),
    "spain": dict(name="Southeast Spain", crs="EPSG:25830", grid="UTM 30N", bounds=[400, 800, 3900, 4300], coarse=4, mid=1, tiles=True,
        home=dict(e=585, n=4125, size=280, depth=15, ve=2), places=dict([("Murcia", (-1.13, 37.99, 3)), ("Almería", (-2.46, 36.84, 3)), ("Alicante", (-0.48, 38.35, 2)), ("Lorca", (-1.70, 37.67, 2)),
            ("Cartagena", (-0.99, 37.60, 2)), ("Granada", (-3.60, 37.18, 2)), ("Águilas", (-1.58, 37.41, 1))])),
    "italy": dict(name="Central Italy", crs="EPSG:32633", grid="UTM 33N", bounds=[200, 500, 4600, 4900], coarse=4, mid=1, tiles=True,
        home=dict(e=349, n=4748, size=45, depth=12, ve=1), places=dict([("L’Aquila", (13.40, 42.35, 3)), ("Perugia", (12.39, 43.11, 3)), ("Norcia", (13.09, 42.79, 3)), ("Amatrice", (13.29, 42.63, 2)),
            ("Ascoli Piceno", (13.58, 42.85, 2)), ("Visso", (13.09, 42.93, 1)), ("Rome", (12.50, 41.90, 3)), ("Ancona", (13.52, 43.62, 2))])),
    # Equal Earth centred on 150 E, so the Pacific is whole and the cut falls in the Atlantic at 30 W.
    "world": dict(name="World", crs="EPSG:8859", grid="Equal Earth", bounds=[-17400, 17400, -8400, 8400], coarse=40, mid=10, tiles=False,
        home=dict(e=0, n=0, size=20000, depth=0, ve=20), places=dict([("Aotearoa New Zealand", (172, -41.5, 3)), ("Japan", (139, 37, 3)), ("California", (-120, 37, 3)), ("Chile", (-71, -33, 3)), ("Türkiye", (34, 39, 3)),
            ("Himalaya", (84, 28.5, 3)), ("Indonesia", (115, -2, 3)), ("Italy", (13, 42.5, 2)), ("Alaska", (-150, 62, 3)), ("East Africa", (36, 0, 2)), ("Iceland", (-18.5, 65, 2)), ("Australia", (134, -25, 2)),
            ("Mexico", (-100, 19, 2)), ("Spain", (-4, 39, 1)), ("Philippines", (122, 13, 1))])),
}


def project(region): return Transformer.from_crs("EPSG:4326", REGIONS[region]["crs"], always_xy=True)


if __name__ == "__main__":
    out = {}
    for k, r in REGIONS.items():
        r = dict(r); t = project(k)
        if "places" in r: r["places"] = [[n, *(round(v / 1000) for v in t.transform(lo, la)), p] for n, (lo, la, p) in r["places"].items()]
        out[k] = r
    (ROOT / "src/regions.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
