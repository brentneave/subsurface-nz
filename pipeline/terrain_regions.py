"""GEBCO_2026 -> height grids for the regions in regions.py other than New Zealand, in the same format as terrain.py.

The world grid also marks points off the edge of the map with -32000, which the viewer leaves out.
"""
import sys, numpy as np, tifffile
from pyproj import Transformer
from scipy.ndimage import gaussian_filter, map_coordinates
from common import RAW, write_bin
from regions import REGIONS
from terrain import delta, PX, FINE, TILE, PACK

SIDE = 90 * PX
def tile(i, j):
    """One 90-degree tile: column i from 180 W, j = 0 north or 1 south."""
    lat, lon = ("n90.0_s0.0", "n0.0_s-90.0")[j], ("w-180.0_e-90.0", "w-90.0_e0.0", "w0.0_e90.0", "w90.0_e180.0")[i]
    return tifffile.imread(RAW / "gebco" / f"gebco_2026_{lat}_{lon}_geotiff.tif")


def crop(lon, lat):
    """Source pixels covering a northern-hemisphere area, with its north-west corner. May span two tiles."""
    x0, x1 = int((lon.min() + 180) * PX) - 4, int((lon.max() + 180) * PX) + 5
    y0, y1 = int((90 - lat.max()) * PX) - 4, int((90 - lat.min()) * PX) + 5
    assert y1 < SIDE
    cols = [tile(i, 0)[y0:y1, max(0, x0 - i * SIDE):min(SIDE, x1 - i * SIDE)] for i in range(x0 // SIDE, (x1 - 1) // SIDE + 1)]
    return np.hstack(cols).astype(np.float32), x0, y0


def region(key):
    r = REGIONS[key]; e0, e1, n0, n1 = (v * 1000 for v in r["bounds"])
    E, N = np.meshgrid(np.arange(e0, e1 + 1, FINE), np.arange(n0, n1 + 1, FINE))
    lon, lat = Transformer.from_crs(r["crs"], "EPSG:4326", always_xy=True).transform(E, N)
    src, x0, y0 = crop(lon, lat)
    H = map_coordinates(src, [(90 - lat) * PX - .5 - y0, (lon + 180) * PX - .5 - x0], order=1, mode="nearest")
    k = r["coarse"] * 1000 // FINE; d = f"{key}/terrain"
    total = write_bin(f"{d}/coarse.bin", delta(gaussian_filter(H, k / 3)[::k, ::k])) + write_bin(f"{d}/mid.bin", delta(gaussian_filter(H, .7)[::2, ::2]))
    nt, mt, m = (e1 - e0) // TILE, (n1 - n0) // TILE, TILE // FINE
    for q in range(0, mt, PACK):
        for p in range(0, nt, PACK):
            a = np.zeros((PACK, PACK, m + 1, m + 1))
            for j in range(q, min(q + PACK, mt)):
                for i in range(p, min(p + PACK, nt)): a[j - q, i - p] = H[j*m:(j+1)*m+1, i*m:(i+1)*m+1]
            total += write_bin(f"{d}/fine_{p//PACK}_{q//PACK}.bin", delta(a))
    print(key, H.shape, "range", H.min(), H.max(), "bytes", total)
    to = Transformer.from_crs("EPSG:4326", r["crs"], always_xy=True)
    for name, lo, la, h in {"california": [("Mt Whitney", -118.2923, 36.5785, 4421), ("Mt Shasta", -122.1949, 41.4092, 4322)], "spain": [("Mulhacén", -3.3117, 37.0535, 3479)], "italy": [("Gran Sasso", 13.5657, 42.4692, 2912), ("Monte Vettore", 13.2756, 42.8242, 2476)]}[key]:
        e, n = to.transform(lo, la); i, j = round((e - e0) / FINE), round((n - n0) / FINE); w = H[j-8:j+9, i-8:i+9]; dj, di = np.unravel_index(w.argmax(), w.shape)
        print(f"  {name} ({h} m): highest within 4 km {w.max():.0f} m, offset ({(di-8)*.5},{(dj-8)*.5}) km")


def world():
    F = 8                                                       # average to 2 arc-minutes first
    G = np.vstack([np.hstack([tile(i, j).reshape(SIDE // F, F, SIDE // F, F).mean((1, 3), dtype=np.float32) for i in range(4)]) for j in (0, 1)])
    r = REGIONS["world"]; e0, e1, n0, n1 = r["bounds"]; inv, fwd = (Transformer.from_crs(*c, always_xy=True) for c in ((r["crs"], "EPSG:4326"), ("EPSG:4326", r["crs"])))
    total = 0; P = PX / F; W = np.pad(G, ((2, 2), (2, 2)), mode="edge"); W[:, :2], W[:, -2:] = W[:, -4:-2], W[:, 2:4]
    for name in ("coarse", "mid"):
        s = r[name]; S = gaussian_filter(W, s / 3.7 / 3)
        E, N = np.meshgrid(np.arange(e0, e1 + 1, s) * 1000., np.arange(n0, n1 + 1, s) * 1000.)
        lon, lat = inv.transform(E, N); ok = np.isfinite(lon) & np.isfinite(lat)
        lon, lat = np.where(ok, lon, 0), np.where(ok, lat, 0); x, y = fwd.transform(lon, lat)
        ok &= np.hypot(x - E, y - N) < 2000                     # points beyond the outline come back somewhere else
        H = map_coordinates(S, [(90 - lat) * P + 1.5, (lon + 180) * P + 1.5], order=1, mode="nearest")
        total += write_bin(f"world/terrain/{name}.bin", delta(np.where(ok, H, -32000)))
        print("world", name, H.shape, "on the map %.0f%%" % (100 * ok.mean()), "range", H[ok].min(), H[ok].max())
    print("bytes", total)


if __name__ == "__main__":
    for k in sys.argv[1:] or ["california", "spain", "italy", "world"]: world() if k == "world" else region(k)
