"""RSQSim synthetic earthquakes (Zenodo 15734819) -> fault patches plus the slip of every M7+ event in a 10,000-year window.

The catalogue lists one row per (event, patch). Files in raw/rsqsim, from download.py:
  *_events.npy, *_patches.npy, *_slip.npy   event id, patch id and slip in metres, one entry per row
  *_catalogue.csv                           time (s) and magnitude of each event
  *.flt                                     three NZTM corners, rake, slip rate (m/s) and fault name of each patch
"""
import re, numpy as np, openpyxl
from common import RAW
from simpack import pack

YEAR, START, SPAN, MIN_MAG, STEP = 365.25 * 86400, 50_000, 10_000, 7.0, 0.15   # STEP: metres of slip per stored unit
LO, HI = [900, 4400, -75.0], [2400, 6300, 0.0]              # the viewer's map area, km
D = RAW / "rsqsim"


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
t = np.loadtxt(D / "whole_nz_catalogue_catalogue.csv", delimiter=",", skiprows=1, usecols=(1, 3)); year, mag = t[:, 0] / YEAR, t[:, 1]
ev, pa, sl = (np.load(D / f"whole_nz_catalogue_{k}.npy") for k in ("events", "patches", "slip"))
assert ev.max() + 1 == len(year) and pa.max() + 1 == len(rows)
ratio = pack("simulation", v, rate, name, nice_names(), ev, pa, sl, year, mag, LO, HI, START, SPAN, MIN_MAG, STEP)
for n in ("alpinegeorge-wairaucombined", "hikkerm", "hopecombined"): print(n, "slip / expected: %.2f" % ratio[n])
