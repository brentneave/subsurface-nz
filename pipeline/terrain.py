"""Terrain + bathymetry: AWS/Tilezen 'terrarium' tiles -> NZTM height grids.

Source: https://registry.opendata.aws/terrain-tiles/ (no login).
In NZ: LINZ 8 m DEM and SRTM/GMTED on land, NOAA ETOPO1 (1 arc-minute) at sea.
"""
import io, math, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter, median_filter, binary_propagation, binary_dilation, distance_transform_edt
from common import RAW, LANDMARKS, to_nztm, to_wgs, write_bin, write_json

E0, E1, N0, N1 = 1_000_000, 2_300_000, 4_700_000, 6_300_000
Z = 9                      # ~230 m pixels at 41 S
TILE, FINE, COARSE = 100_000, 500, 4000
URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{}/{}/{}.png"


def px(lon, lat):
    n = 256 * 2**Z
    s = np.sin(np.radians(lat))
    return (np.asarray(lon) % 360 + 180) / 360 * n, (0.5 - np.log((1 + s) / (1 - s)) / (4 * math.pi)) * n


def fetch(xy):
    x, y = xy
    f = RAW / "terrain" / f"{Z}_{x}_{y}.png"
    if not f.exists():
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_bytes(urllib.request.urlopen(URL.format(Z, x % 2**Z, y), timeout=60).read())
    a = np.asarray(Image.open(io.BytesIO(f.read_bytes())).convert("RGB")).astype(np.float32)
    return x, y, a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768


def repair(m):
    """Replace defects in the source tiles (e.g. a single pixel row at 36.119 S reading up to
    16 000 m in 170 m of water, and a cluster in Golden Bay). Seeds deviate > 900 m from the
    5x5 median; they grow through touching pixels deviating > 100 m, then take the median of
    the surrounding good pixels."""
    dev = np.abs(m - median_filter(m, 5))
    seed = dev > 900
    bad = binary_propagation(seed, structure=np.ones((3, 3)), mask=dev > 100)
    bad = binary_dilation(bad, np.ones((3, 3)))
    idx = distance_transform_edt(bad, return_distances=False, return_indices=True)
    filled = m[tuple(idx)]
    print(f"repaired {bad.sum()} of {m.size} source pixels ({seed.sum()} seeds)")
    return np.where(bad, median_filter(filled, 5), m)


def main():
    es = np.arange(E0, E1 + 1, FINE)
    ns = np.arange(N0, N1 + 1, FINE)
    E, N = np.meshgrid(es, ns)
    lon, lat = to_wgs.transform(E, N)
    X, Y = px(lon, lat)
    x0, x1 = int(X.min() // 256), int(X.max() // 256)
    y0, y1 = int(Y.min() // 256), int(Y.max() // 256)
    mosaic = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256), np.float32)
    jobs = [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]
    print(len(jobs), "tiles")
    with ThreadPoolExecutor(12) as p:
        for x, y, a in p.map(fetch, jobs):
            mosaic[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = a
    mosaic = repair(mosaic)
    smooth = gaussian_filter(mosaic, 0.8)      # anti-alias 230 m -> 500 m
    H = map_coordinates(smooth, [Y - y0 * 256 - .5, X - x0 * 256 - .5], order=1, mode="nearest")
    k = COARSE // FINE
    C = gaussian_filter(H, k / 3)[::k, ::k]
    total = write_bin("terrain/coarse.bin", np.round(C).astype(np.int16))
    total += write_bin("terrain/mid.bin", np.round(gaussian_filter(H, .7)[::2, ::2]).astype(np.int16))
    m = TILE // FINE
    nt, mt, g = (E1 - E0) // TILE, (N1 - N0) // TILE, 4          # 4 x 4 tiles per file
    for q in range(0, mt, g):
        for p in range(0, nt, g):
            pack = np.zeros((g, g, m + 1, m + 1), np.int16)
            for j in range(q, min(q + g, mt)):
                for i in range(p, min(p + g, nt)):
                    pack[j - q, i - p] = np.round(H[j*m:(j+1)*m+1, i*m:(i+1)*m+1])
            total += write_bin(f"terrain/fine_{p//g}_{q//g}.bin", pack)
    write_json("terrain/meta.json", dict(e0=E0, n0=N0, e1=E1, n1=N1, coarse=COARSE, mid=2*FINE, fine=FINE, tile=TILE,
               nx=C.shape[1], ny=C.shape[0], min=float(H.min()), max=float(H.max())))
    print("range", H.min(), H.max(), "bytes", total)
    for name, (lo, la) in LANDMARKS.items():
        e, n = to_nztm.transform(lo, la)
        i, j = round((e - E0) / FINE), round((n - N0) / FINE)
        w = H[j-8:j+9, i-8:i+9]
        dj, di = np.unravel_index(w.argmax(), w.shape)
        print(f"{name}: here {H[j,i]:.0f} m; highest within 4 km {w.max():.0f} m, offset ({(di-8)*.5},{(dj-8)*.5}) km")


main()
