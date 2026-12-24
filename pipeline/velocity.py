"""NZ-Wide 2.3 P-wave velocity -> 5 km NZTM grid at the model's own depth nodes.

The model is a rectilinear grid (uneven spacing) in a Transverse Mercator frame: central
meridian 173 E, origin 41.7638 S 172.9037 E, rotated 140 degrees. Velocity between nodes is defined by linear
interpolation (authors' README), which is what is used here.
"""
import numpy as np
from pyproj import Transformer
from scipy.interpolate import RegularGridInterpolator
from common import RAW, LANDMARKS, to_nztm, to_wgs, write_bin, write_json

E0, N0, STEP, NX, NY = 900_000, 4_400_000, 5000, 301, 381
DEPTHS = [-3.5, -1, 1, 3, 5, 8, 15, 23, 30, 34, 38, 42, 48, 55, 65, 85, 105, 130, 155, 185, 225, 275, 370]
VMIN, VMAX, SF_MAX = 1.5, 9.6, 4.0

a = np.loadtxt(RAW / "velocity" / "vlnzw2p3dnxyzltln.tbl.txt", skiprows=2)
xs, ys, zs = (np.unique(a[:, k]) for k in (6, 7, 8))
order = np.lexsort((a[:, 8], a[:, 7], a[:, 6]))
cube = lambda col: a[order, col].reshape(len(xs), len(ys), len(zs))

tm = Transformer.from_crs("EPSG:4326", "+proj=tmerc +lat_0=0 +lon_0=173 +k=0.9996 +ellps=clrk66 +units=km", always_xy=True)
ox, oy = tm.transform(172.9037, -41.7638)
c, s = np.cos(np.radians(140)), np.sin(np.radians(140))


def model_xy(lon, lat):
    X, Y = tm.transform(lon, lat); X, Y = X - ox, Y - oy
    return -(c * X + s * Y), -s * X + c * Y


# Check: our frame must reproduce the latitude/longitude the authors list for every node.
mx, my = model_xy(a[:, 10], a[:, 9])
err = np.hypot(mx - a[:, 6], my - a[:, 7])
inner = (abs(a[:, 6]) < 400) & (abs(a[:, 7]) < 740)
print(f"node position error km: median {np.median(err):.4f}, max within the model core {err[inner].max():.3f}")
assert err[inner].max() < 0.5

E, N = np.meshgrid(E0 + STEP * np.arange(NX), N0 + STEP * np.arange(NY))
x, y = model_xy(*to_wgs.transform(E, N))
vp, sf = (RegularGridInterpolator((xs, ys, zs), cube(k), bounds_error=False, fill_value=np.nan) for k in (0, 4))
vol = np.zeros((len(DEPTHS), NY, NX), np.uint8)
for k, d in enumerate(DEPTHS):
    p = np.stack([x, y, np.full_like(x, d)], -1)
    v, r = vp(p), sf(p)
    ok = np.isfinite(v) & (r < SF_MAX)
    vol[k][ok] = np.clip(1 + 254 * (v[ok] - VMIN) / (VMAX - VMIN), 1, 255).round()
    print(f"{d:6} km  resolved {ok.mean():5.1%}  Vp {v[ok].min() if ok.any() else 0:.2f}-{v[ok].max() if ok.any() else 0:.2f}")
print("bytes", write_bin("velocity/vp.bin", vol))
write_json("velocity/vp.json", dict(nx=NX, ny=NY, z=[-d for d in DEPTHS], e0=E0/1000, n0=N0/1000, dx=STEP/1000, dy=STEP/1000, vmin=VMIN, vmax=VMAX))
for name, (lo, la) in LANDMARKS.items():
    q = np.array([[*model_xy(lo, la), 23.]])
    e, n = to_nztm.transform(lo, la)
    g = vol[DEPTHS.index(23), round((n - N0) / STEP), round((e - E0) / STEP)]
    print(f"{name}: Vp at 23 km source {vp(q)[0]:.2f}, our grid {VMIN + (g - 1) / 254 * (VMAX - VMIN):.2f}, SF {sf(q)[0]:.2f}")
