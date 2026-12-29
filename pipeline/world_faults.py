"""GEM Global Active Faults (harmonised GeoJSON, CC BY-SA 4.0) -> fault surfaces for the world map.

Each trace is extended down its dip. The first half of every part's vertices is the trace itself, which the viewer also draws as a line.
Where the database gives no dip or depth, the surface is vertical and 15 km deep.
"""
import json, re, numpy as np
from common import RAW
from regions import project
from tsurf import write_mesh

F = json.load(open(RAW / "world/gem_active_faults_harmonized.geojson"))["features"]
to = project("world"); CUT = -30.0                                    # longitude where the map is cut
nums = lambda s: [float(x) if x else None for x in re.findall(r"-?\d*\.?\d+|(?<=,)(?=[,)])", s)] if s else []
first = lambda s: next(iter(nums(s)), None)
az = {d: i * 22.5 for i, d in enumerate("N NNE NE ENE E ESE SE SSE S SSW SW WSW W WNW NW NNW".split())}


def pieces(c):
    """Split a trace where it crosses the edge of the map; longitudes come back within 180 degrees of the centre."""
    lon = (c[:, 0] - CUT) % 360; out, a = [], 0
    for i in range(1, len(c)):
        if abs(lon[i] - lon[i - 1]) > 180: out.append((a, i)); a = i
    out.append((a, len(c)))
    return [np.stack([lon[a:b] + CUT, c[a:b, 1]], 1) for a, b in out if b - a > 1]


def thin(p, tol):
    """Douglas-Peucker, km."""
    if len(p) < 3: return p
    a, b = p[0], p[-1]; d = b - a; L = np.hypot(*d)
    r = np.abs(d[0] * (p[:, 1] - a[1]) - d[1] * (p[:, 0] - a[0])) / L if L > 1e-9 else np.hypot(*(p - a).T)
    k = int(r.argmax())
    return np.vstack([thin(p[:k + 1], tol)[:-1], thin(p[k:], tol)]) if r[k] > tol else np.array([a, b])


parts, stats = [], dict(guess_dip=0, guess_depth=0, rate=0)
for f in F:
    q = f["properties"]; c = np.array([x[:2] for x in f["geometry"]["coordinates"]], float)
    slip = nums(q.get("net_slip_rate")); dip, bottom, top = first(q.get("average_dip")), first(q.get("lower_seis_depth")), first(q.get("upper_seis_depth"))
    gd, gb = dip is None or not 0 < dip <= 90, bottom is None or bottom <= 0
    dip = 90. if gd else dip; bottom = 15. if gb else bottom
    stats["guess_dip"] += gd; stats["guess_depth"] += gb; stats["rate"] += bool(slip and slip[0])
    for s in pieces(c):
        # Work in km on the map, and move the lower edge along the dip direction there.
        m = thin(np.stack(to.transform(s[:, 0], s[:, 1]), 1) / 1000, 2.0)
        if not np.isfinite(m).all() or np.hypot(*np.ptp(m, axis=0)) < .5: continue
        d = m[-1] - m[0]; L = np.hypot(*d)
        side = np.array([d[1], -d[0]]) / L if L > 1e-6 else np.zeros(2)  # right of the trace, the usual convention
        if q.get("dip_dir") in az:
            a = np.radians(az[q["dip_dir"]])
            if side @ [np.sin(a), np.cos(a)] < 0: side = -side
        off = side * min(bottom / np.tan(np.radians(dip)), 250) if dip < 89.5 else np.zeros(2)
        v = np.vstack([np.c_[m, np.zeros(len(m))], np.c_[m + off, np.full(len(m), -bottom)]]) * 1000; n = len(m)
        t = np.array([x for i in range(n - 1) for x in ((i, i + n, i + 1), (i + 1, i + n, i + n + 1))])
        name = q.get("name") or q.get("fs_name") or ("Plate boundary" if q["catalog_name"] == "Bird 2003" else "Unnamed fault")
        parts.append((dict(name=str(name).strip(), slip=slip[0] if slip and slip[0] else None, lo=slip[1] if len(slip) > 1 else None, hi=slip[2] if len(slip) > 2 else None,
            sense=(q.get("slip_type") or "").replace("_", " ").replace("-", " and ").lower() or None, dip=None if gd else round(dip), cat=q["catalog_name"]), v, t))
print(len(F), "features,", len(parts), "pieces,", stats)
s = np.array([p[0]["slip"] for p in parts if p[0]["slip"]]); print("rate mm/yr percentiles", np.percentile(s, [0, 5, 50, 95, 100]), "negative:", (s < 0).sum())
write_mesh("world/faults", parts, {})
# Check: independent positions near three well-known faults.
for name, lo, la in (("San Andreas", -119.69, 35.14), ("Alpine", 170.0, -43.4), ("North Anatolian", 38.98, 39.97)):
    e, n = (x / 1000 for x in to.transform(lo, la)); d, w = min((np.hypot(p[1][:, 0] / 1000 - e, p[1][:, 1] / 1000 - n).min(), p[0]["name"]) for p in parts)
    print(f"{name}: nearest vertex {d:.0f} km, '{w}'")
