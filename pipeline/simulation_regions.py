"""Simulated earthquakes for California, southeast Spain and central Italy -> the same files as simulation.py, plus fault surfaces coloured by slip rate.

All three are RSQSim runs with one binary row per (event, patch): *.eList (event, from 1), *.pList (patch, from 1), *.dList (slip, m).
Fault files hold three corners (m), rake, slip rate (m/s), a flag and a fault name per patch.
"""
import re, sys, numpy as np, json
from pyproj import Transformer
from scipy.spatial import cKDTree
from common import RAW
from regions import REGIONS
from simpack import pack
from tsurf import simplify, write_mesh

YEAR = 365.25 * 86400


def rows(folder, stem):
    g = lambda x, t: np.fromfile(RAW / folder / f"{stem}.{x}", t)
    return g("eList", "<i4"), g("pList", "<i4") - 1, g("dList", "<f8")


def patches(path, src, region):
    """Corners in km in the region's projection, slip rate in mm/yr, and the remaining columns."""
    r = [l.split() for l in open(path) if l.strip() and l[0] != "#"]
    v = np.array([x[:9] for x in r], float).reshape(-1, 3)
    if src != REGIONS[region]["crs"]: v[:, 0], v[:, 1] = Transformer.from_crs(src, REGIONS[region]["crs"], always_xy=True).transform(v[:, 0], v[:, 1])
    return v.reshape(-1, 3, 3) / 1000, np.array([float(x[10]) for x in r]) * YEAR * 1000, r


def event_list(path):
    """Time (years) and magnitude of each event in an eqs.*.out file, which echoes its inputs first."""
    out = []
    for l in open(path):
        p = l.split()
        if len(p) == 9 and l[0] != "%" and "=" not in l: out.append((float(p[0]) / YEAR, float(p[2])))
    return np.array(out).T


def surfaces(region, tri, rate, name, nice, share=.25):
    """One simplified surface per fault, from the same patches as the simulation."""
    parts = []
    for n in np.unique(name):
        k = name == n; v = tri[k].reshape(-1, 3) * 1000
        p, q = simplify(v, np.arange(len(v)).reshape(-1, 3), max(40, int(k.sum() * share)))
        a, b = np.percentile(rate[k], [5, 95])
        s = lambda x: float("%.2g" % x)
        parts.append((dict(name=nice(n), slip=s(rate[k].mean()), lo=s(a), hi=s(b), sense=None, dip=None), p, q))
    write_mesh(f"{region}/faults", parts, {})


def box(region, depth):
    e0, e1, n0, n1 = REGIONS[region]["bounds"]
    return [e0, n0, -depth], [e1, n1, .2]


def california():
    # The catalogue's faults carry only section numbers. The GEM database holds the same UCERF3 faults with their names,
    # so each patch takes the name of the nearest trace: by its own fault's shallowest patches, so that dip does not matter.
    tri, rate, r = patches(RAW / "california/geometry.flt", "EPSG:32611", "california")
    F = json.load(open(RAW / "world/gem_active_faults_harmonized.geojson"))["features"]
    to = Transformer.from_crs("EPSG:4326", REGIONS["california"]["crs"], always_xy=True)
    P, N = [], []
    for f in F:
        if f["properties"]["catalog_name"] != "UCERF3": continue
        c = np.array(f["geometry"]["coordinates"])[:, :2]; c = np.stack(to.transform(c[:, 0], c[:, 1]), 1) / 1000
        for a, b in zip(c, c[1:]):
            m = max(2, int(np.hypot(*(b - a)) / .5)); P.append(a + np.linspace(0, 1, m)[:, None] * (b - a)); N += [f["properties"]["name"]] * m
    tree, N = cKDTree(np.vstack(P)), np.array(N)
    group = np.array([x[12] for x in r]); c = tri.mean(1); name = np.empty(len(r), object); off = np.zeros(len(r))
    for g in np.unique(group):
        k = np.flatnonzero(group == g); top = k[c[k, 2] > c[k, 2].max() - 1]
        d, i = tree.query(c[top, :2]); near = N[i]
        _, j = cKDTree(c[top, :2]).query(c[k, :2]); name[k] = near[j]; off[k] = d[j]
    print("name distance km, percentiles 50 90 99:", np.percentile(off, [50, 90, 99]).round(1), len(set(name)), "names")
    name[off > 6] = "Unnamed fault"; print("unnamed patches:", (off > 6).sum(), "of", len(off))
    m = np.loadtxt(RAW / "california/catalog_m6.5.csv", delimiter=",", skiprows=1, usecols=(0, 1, 2))
    e, p, d = rows("california", "window")
    ids = m[:, 0].astype(int); pos = np.searchsorted(ids, e); ok = (pos < len(ids)) & (ids[np.minimum(pos, len(ids) - 1)] == e)
    name = name.astype(str); nice = lambda n: re.sub(r" \((.*?)\)", r", \1", re.sub(r" (2011 CFM|rev)\b", "", n)).replace("HIll", "Hill").strip()
    lo, hi = box("california", 25)
    ratio = pack("california/simulation", tri, rate, name, nice, pos[ok], p[ok], d[ok], m[:, 1] / YEAR, m[:, 2], lo, hi, 300_000, 10_000, 6.5, .1)
    print({n: round(float(ratio[n]), 2) for n in ratio if "San Andreas" in n or "Hayward" in n})
    surfaces("california", tri, rate, name, nice, .12)


def spain():
    tri, rate, r = patches(RAW / "spain/EBSZ_modif2.flt", "EPSG:32630", "spain")
    full = {"AlhamaDeMurciaF": "Alhama de Murcia", "BajoSeguraF": "Bajo Segura", "CarbonerasF": "Carboneras", "CarrascoyF": "Carrascoy", "LosTollosF": "Los Tollos", "PalomaresF": "Palomares"}
    name = np.array([full[x[12].rsplit("_", 1)[0]] for x in r])
    y, m = event_list(RAW / "spain/eqs.EBSZ.out"); e, p, d = rows("spain", "EBSZ_21"); assert e.max() == len(y)
    print("events", len(y), "to year", y[-1], "M6+ after 10,000:", ((m >= 6) & (y > 1e4)).sum(), "M6.5+", ((m >= 6.5) & (y > 1e4)).sum(), "max", m[y > 1e4].max())
    lo, hi = box("spain", 16)
    print(pack("spain/simulation", tri, rate, name, str, e - 1, p, d, y, m, lo, hi, 10_000, 50_000, 5.5, .05))
    surfaces("spain", tri, rate, name, str)


def italy():
    tri, rate, r = patches(RAW / "italy/Nodes_RSQSim_300.flt", "EPSG:32633", "italy")
    full = {"CupiUssita": "Cupi–Ussita", "CU": "Cupi–Ussita", "MtBove": "Monte Bove", "MB": "Monte Bove", "MtPorche": "Monte Porche", "MP": "Monte Porche", "VettoretoRedentore": "Vettoretto–Redentore", "VR": "Vettoretto–Redentore"}
    name = np.array([full[x[12].split("_")[0]] for x in r])
    y, m = event_list(RAW / "italy/eqs.italy.out"); e, p, d = rows("italy", "italy"); assert e.max() == len(y)
    late = y > 5e4; print("events", len(y), "to year", y[-1], "M5.5+", ((m >= 5.5) & late).sum(), "M6+", ((m >= 6) & late).sum(), "max", m[late].max())
    lo, hi = box("italy", 13)
    print(pack("italy/simulation", tri, rate, name, str, e - 1, p, d, y, m, lo, hi, 50_000, 50_000, 5.5, .02))
    surfaces("italy", tri, rate, name, str)


if __name__ == "__main__":
    for n in sys.argv[1:] or ["california", "spain", "italy"]: globals()[n]()
