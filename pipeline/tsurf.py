"""GOCAD TSurf reader and quantised mesh writer shared by the fault and geology converters."""
import numpy as np, pyfqmr
from common import write_bin, write_json


def parse(text):
    """Yield (name, vertices, triangles) for each TSurf object in a file."""
    for block in text.split("GOCAD TSurf")[1:]:
        name, ids, v, t = "", [], [], []
        for l in block.splitlines():
            if l.startswith(("VRTX", "PVRTX")):
                p = l.split(); ids.append(int(p[1])); v.append((float(p[2]), float(p[3]), float(p[4])))
            elif l.startswith("TRGL"): t.append([int(i) for i in l.split()[1:4]])
            elif l.lower().startswith("name:"): name = l[5:].strip()
            assert not l.startswith("ATOM"), "ATOM vertices not handled"
        ids, v, t = np.array(ids), np.array(v), np.array(t)
        lut = np.zeros(ids.max() + 1, int); lut[ids] = np.arange(len(ids))
        yield name, v, lut[t]


def simplify(v, t, target):
    # Weld duplicate vertices first, or the decimator tears the mesh at their seams.
    u, inv = np.unique(np.round(v, 2), axis=0, return_inverse=True)
    t = inv.ravel()[t]; t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    if len(t) <= target: return u, t
    # The decimator's error threshold assumes coordinates of order one. Borders are kept, so faults keep their outline.
    o, k = u.mean(0), np.ptp(u, axis=0).max()
    m = pyfqmr.Simplify(); m.setMesh((u - o) / k, t)
    m.simplify_mesh(target_count=target, aggressiveness=4, preserve_border=True, verbose=False)
    p, q, _ = m.getMesh()
    return p * k + o, q


def write_mesh(path, parts, extra):
    """parts: list of (attributes, vertices, triangles). Positions are uint16 over the bounding box."""
    V = np.vstack([p[1] for p in parts]); lo, hi = V.min(0), V.max(0)
    q = np.round((V - lo) / (hi - lo) * 65535).astype(np.uint16)
    T, meta, v0, t0 = [], [], 0, 0
    for attrs, v, t in parts:
        T.append(t + v0); meta.append({**attrs, "v": [v0, len(v)], "t": [t0, len(t)]}); v0 += len(v); t0 += len(t)
    n = write_bin(path + ".bin", np.frombuffer(q.tobytes() + b"\0" * (-q.nbytes % 4) + np.vstack(T).astype("<u4").tobytes(), np.uint8))
    write_json(path + ".json", dict(nv=v0, nt=t0, lo=(lo / 1000).tolist(), hi=(hi / 1000).tolist(), parts=meta, **extra))
    print(path, "vertices", v0, "triangles", t0, "bytes", n, "quantum m", (hi - lo) / 65535)
