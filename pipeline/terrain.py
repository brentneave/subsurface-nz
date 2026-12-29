"""GEBCO_2026 Grid (15 arc-second GeoTIFF tiles) -> NZTM height grids, stored as x-differenced int16.

Source: https://www.gebco.net/data-products/gridded-bathymetry-data (public domain, no login).
The global zip is 4 GB, so download.py fetches only the two southern tiles that cover New Zealand.
"""
import numpy as np, tifffile
from scipy.ndimage import map_coordinates, gaussian_filter
from common import RAW, LANDMARKS, to_nztm, to_wgs, write_bin, write_json

E0, E1, N0, N1 = 900_000, 2_400_000, 4_400_000, 6_300_000
TILE, FINE, COARSE, PACK = 100_000, 500, 4000, 4
LON0, LAT0 = 160.0, -30.0            # crop: 160 E .. 175 W, 30 .. 60 S
PX = 240                             # pixels per degree


def delta(a):
    d = np.round(a).astype(np.int16)
    return np.concatenate([d[..., :1], np.diff(d, axis=-1)], axis=-1).astype(np.int16)


def main():
    rd = lambda f: tifffile.imread(RAW / "gebco" / f"gebco_2026_n0.0_s-90.0_{f}_geotiff.tif")
    r = slice(30 * PX, 60 * PX)
    west = rd("w90.0_e180.0")[r, 70 * PX:]
    src = np.hstack([west, rd("w-180.0_e-90.0")[r, :5 * PX]]).astype(np.float32)
    E, N = np.meshgrid(np.arange(E0, E1 + 1, FINE), np.arange(N0, N1 + 1, FINE))
    lon, lat = to_wgs.transform(E, N)
    H = map_coordinates(src, [(LAT0 - lat) * PX - .5, (lon % 360 - LON0) * PX - .5], order=1, mode="nearest")
    k = COARSE // FINE
    C, M = gaussian_filter(H, k / 3)[::k, ::k], gaussian_filter(H, .7)[::2, ::2]
    total = write_bin("terrain/coarse.bin", delta(C)) + write_bin("terrain/mid.bin", delta(M))
    nt, mt, m = (E1 - E0) // TILE, (N1 - N0) // TILE, TILE // FINE
    for q in range(0, mt, PACK):
        for p in range(0, nt, PACK):
            a = np.zeros((PACK, PACK, m + 1, m + 1))
            for j in range(q, min(q + PACK, mt)):
                for i in range(p, min(p + PACK, nt)):
                    a[j - q, i - p] = H[j*m:(j+1)*m+1, i*m:(i+1)*m+1]
            total += write_bin(f"terrain/fine_{p//PACK}_{q//PACK}.bin", delta(a))
    print("coarse", C.shape, "mid", M.shape, "range", H.min(), H.max(), "bytes", total)
    for name, (lo, la) in LANDMARKS.items():
        e, n = to_nztm.transform(lo, la)
        i, j = round((e - E0) / FINE), round((n - N0) / FINE)
        w = H[j-8:j+9, i-8:i+9]
        dj, di = np.unravel_index(w.argmax(), w.shape)
        print(f"{name}: here {H[j,i]:.0f} m; highest within 4 km {w.max():.0f} m, offset ({(di-8)*.5},{(dj-8)*.5}) km")


if __name__ == "__main__": main()
