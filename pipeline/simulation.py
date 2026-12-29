"""RSQSim synthetic earthquakes (Zenodo 15734819) -> fault patches plus the slip of every M7+ event in a 10,000-year window.

The catalogue lists one row per (event, patch). Files in raw/rsqsim, from download.py:
  *_events.npy, *_patches.npy, *_slip.npy   event id, patch id and slip in metres, one entry per row
  *_catalogue.csv                           time (s) and magnitude of each event
  *.flt                                     three NZTM corners, rake, slip rate (m/s) and fault name of each patch
"""
import re, numpy as np, openpyxl
from common import RAW, write_bin, write_json

YEAR, START, SPAN, MIN_MAG, STEP = 365.25 * 86400, 50_000, 10_000, 7.0, 0.15   # STEP: metres of slip per stored unit
LO, HI = np.array([900, 4400, -75.0]), np.array([2400, 6300, 0.0])              # the viewer's map area, km
D = RAW / "rsqsim"
planes = lambda a, t: np.asarray(a, t).reshape(-1, 1).view("u1").T.tobytes()    # byte planes compress better


def nice_names():
    """Simulation names are run-together CFM names ('alpinegeorge-wairaucombined'); recover the CFM spelling."""
    rows = openpyxl.load_workbook(RAW / "cfm/NZ_CFM_v1_0.xlsx", data_only=True).active.iter_rows(min_row=2, values_only=True)
    cfm = [str(r[2]).strip() for r in rows]
    def part(tok):
        best = None
        for c in cfm:
            keep = [i for i, ch in enumerate(c) if ch.isalnum()]; low = "".join(c[i] for i in keep).lower()
            if low.startswith(tok) and (best is None or len(c) < len(best[0])): best = (c, keep[len(tok) - 1] + 1)
        return best[0][:best[1]] if best else tok.capitalize()
    fixed = {"hikkerm": "Hikurangi–Kermadec subduction zone", "puysegur": "Puysegur subduction zone"}
    return lambda n: fixed.get(n) or "–".join(part(re.sub(r"[^a-z0-9]", "", t)) for t in n.replace("combined", "").strip("-").split("-") if t)


rows = [l.split() for l in open(D / "whole_nz_faults_2500_tapered_slip.flt")]
v = np.array([r[:9] for r in rows], float).reshape(-1, 3, 3) / 1000
rate, name = np.array([float(r[10]) for r in rows]) * YEAR * 1000, np.array([r[12] for r in rows])
c = v.mean(1); keep = ((c[:, :2] > LO[:2]) & (c[:, :2] < HI[:2])).all(1)        # the subduction zone runs on to the Kermadecs
order = np.flatnonzero(keep)[np.argsort(name[keep], kind="stable")]             # patches of one fault together
new = np.full(len(rows), -1); new[order] = np.arange(len(order))
q = np.clip(np.round((np.clip(v[order], LO, HI) - LO) / (HI - LO) * 65535), 0, 65535).astype("<u2")
pts, idx = np.unique(q.reshape(-1, 3), axis=0, return_inverse=True); idx = idx.ravel()
names, first = np.unique(name[order], return_index=True); nice = nice_names()

t = np.loadtxt(D / "whole_nz_catalogue_catalogue.csv", delimiter=",", skiprows=1, usecols=(1, 3)); year, mag = t[:, 0] / YEAR, t[:, 1]
ev, pa, sl = (np.load(D / f"whole_nz_catalogue_{k}.npy") for k in ("events", "patches", "slip"))
assert ev.max() + 1 == len(year) and pa.max() + 1 == len(rows)
use = (year[ev] >= START) & (year[ev] < START + SPAN) & (mag[ev] >= MIN_MAG) & (new[pa] >= 0) & (sl >= STEP / 2)
e, p, s = ev[use], new[pa[use]], sl[use]
o = np.lexsort((p, year[e])); e, p, s = e[o], p[o], s[o]
ids, at, count = np.unique(e, return_index=True, return_counts=True); k = np.argsort(at); ids, at, count = ids[k], at[k], count[k]
units = np.clip(np.round(s / STEP), 1, 255)

size = write_bin("simulation/patches.bin", np.frombuffer(planes(pts, "<u2") + planes(np.diff(idx, prepend=0), "<i4"), "u1"))
size2 = write_bin("simulation/events.bin", np.frombuffer(planes(np.diff(p, prepend=0), "<i4") + units.astype("u1").tobytes(), "u1"))
fault = [dict(name=nice(n), p=int(a), rate=round(float(np.mean(rate[order][a:b])), 2)) for n, a, b in zip(names, first, [*first[1:], len(order)])]
write_json("simulation/simulation.json", dict(nv=len(pts), nt=len(order), n=len(p), lo=LO.tolist(), hi=HI.tolist(), span=SPAN, step=STEP, faults=fault,
    events=[[round(float(year[i] - START), 1), round(float(mag[i]), 1), int(a), int(b)] for i, a, b in zip(ids, at, count)]))
print(len(order), "patches,", len(pts), "corners,", len(ids), "events,", len(p), "slips;", size, size2, "bytes")

# Check: rebuilt slip over the window against the rate each fault was loaded with.
tot = np.bincount(p, units * STEP, len(order)); f = np.repeat(np.arange(len(names)), np.diff([*first, len(order)]))
ratio = np.bincount(f, tot) / np.bincount(f, rate[order] * SPAN / 1000)
for n in ("alpinegeorge-wairaucombined", "hikkerm", "hopecombined"): print(nice(n), "slip / expected: %.2f" % ratio[list(names).index(n)])
print("largest rounding loss: %.2f m" % np.abs(units * STEP - s).max(), "| names:", [x["name"] for x in fault][::25])
