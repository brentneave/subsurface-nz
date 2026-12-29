"""Pack simulated ruptures for the viewer: fault patches, plus the slip of every event kept."""
import numpy as np
from common import write_bin, write_json

planes = lambda a, t: np.asarray(a, t).reshape(-1, 1).view("u1").T.tobytes()    # byte planes compress better


def pack(out, tri, rate, name, nice, row_event, row_patch, row_slip, year, mag, lo, hi, start, span, min_mag, step):
    """tri: patches x 3 corners x (e, n, z) in km. rate: mm/yr. name: fault of each patch.
    row_*: one entry per (event, patch), indices from 0, slip in metres. year, mag: one entry per event. step: metres per stored unit."""
    lo, hi, name = np.array(lo, float), np.array(hi, float), np.asarray(name)
    c = tri.mean(1); keep = ((c[:, :2] > lo[:2]) & (c[:, :2] < hi[:2])).all(1)
    order = np.flatnonzero(keep)[np.argsort(name[keep], kind="stable")]             # patches of one fault together
    new = np.full(len(tri), -1); new[order] = np.arange(len(order))
    q = np.clip(np.round((np.clip(tri[order], lo, hi) - lo) / (hi - lo) * 65535), 0, 65535).astype("<u2")
    pts, idx = np.unique(q.reshape(-1, 3), axis=0, return_inverse=True); idx = idx.ravel()
    names, first = np.unique(name[order], return_index=True)
    use = (year[row_event] >= start) & (year[row_event] < start + span) & (mag[row_event] >= min_mag) & (new[row_patch] >= 0) & (row_slip >= step / 2)
    e, p, s = row_event[use], new[row_patch[use]], row_slip[use]
    o = np.lexsort((p, year[e])); e, p, s = e[o], p[o], s[o]
    ids, at, count = np.unique(e, return_index=True, return_counts=True); k = np.argsort(at); ids, at, count = ids[k], at[k], count[k]
    units = np.clip(np.round(s / step), 1, 255)
    size = write_bin(f"{out}/patches.bin", np.frombuffer(planes(pts, "<u2") + planes(np.diff(idx, prepend=0), "<i4"), "u1"))
    size += write_bin(f"{out}/events.bin", np.frombuffer(planes(np.diff(p, prepend=0), "<i4") + units.astype("u1").tobytes(), "u1"))
    fault = [dict(name=nice(n), p=int(a), rate=round(float(np.mean(rate[order][a:b])), 2)) for n, a, b in zip(names, first, [*first[1:], len(order)])]
    write_json(f"{out}/simulation.json", dict(nv=len(pts), nt=len(order), n=len(p), lo=lo.tolist(), hi=hi.tolist(), span=span, step=step, faults=fault,
        events=[[round(float(year[i] - start), 1), round(float(mag[i]), 1), int(a), int(b)] for i, a, b in zip(ids, at, count)]))
    # Check: rebuilt slip over the window against the rate each fault was loaded with.
    tot = np.bincount(p, units * step, len(order)); f = np.repeat(np.arange(len(names)), np.diff([*first, len(order)]))
    ratio = np.bincount(f, tot, len(names)) / np.maximum(np.bincount(f, rate[order] * span / 1000, len(names)), 1e-9)
    print(out, len(order), "patches,", len(ids), "events,", len(p), "rows,", size, "bytes; slip clipped at", 255 * step, "m in", int((s > 255 * step).sum()), "rows; largest total %.0f m" % tot.max())
    return dict(zip(names, ratio))
