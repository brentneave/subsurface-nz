"""Shared conventions for every converter.

Horizontal CRS : NZTM2000 (EPSG:2193), metres.
Vertical       : elevation in metres, positive up, 0 = mean sea level.
Outputs        : gzip'd little-endian binaries + a JSON sidecar in public/data.
"""
import gzip, json, os
from pathlib import Path
import numpy as np
from pyproj import Transformer

ROOT = Path(__file__).resolve().parent.parent
RAW = Path(os.environ.get("SUBSURFACE_RAW", ROOT / "raw"))
OUT = ROOT / "public" / "data"
to_nztm = Transformer.from_crs(4326, 2193, always_xy=True)
to_wgs = Transformer.from_crs(2193, 4326, always_xy=True)

# lon, lat of independent, well-known places used in position checks
LANDMARKS = {
    "Aoraki / Mt Cook": (170.1418, -43.5950),
    "Mt Ruapehu": (175.5685, -39.2817),
    "Mt Taranaki": (174.0634, -39.2968),
    "Wellington": (174.7762, -41.2865),
    "Auckland": (174.7633, -36.8485),
}


def write_bin(path, arr):
    path = OUT / path
    path.parent.mkdir(parents=True, exist_ok=True)
    a = np.ascontiguousarray(arr)
    a = a.astype(a.dtype.newbyteorder("<"))
    path.write_bytes(gzip.compress(a.tobytes(), 9, mtime=0))
    return path.stat().st_size


def write_json(path, obj):
    path = OUT / path
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, separators=(",", ":")))
