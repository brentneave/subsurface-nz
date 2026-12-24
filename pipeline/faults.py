"""NZ Community Fault Model v1.0: 880 GOCAD surfaces (NZTM, metres) -> one simplified mesh with attributes."""
import zipfile, numpy as np, openpyxl
from common import RAW, LANDMARKS, to_nztm
from tsurf import parse, simplify, write_mesh

rows = openpyxl.load_workbook(RAW / "cfm/NZ_CFM_v1_0.xlsx", data_only=True).active.iter_rows(values_only=True)
head = next(rows); table = {str(r[2]).strip().lower(): dict(zip(head, r)) for r in rows}
z = zipfile.ZipFile(RAW / "cfm/NZ_CFM_v1_0_Tsurf.zip")
text = z.read("Tsurf_combined/NZ_CFM_v1_0.ts").decode("latin-1")
num = lambda x: float(x) if isinstance(x, (int, float)) and x != 0 else None   # the table uses 0 for 'not given'
parts, missing, n0 = [], [], 0
for name, v, t in parse(text):
    r = table.get({"puyseguer": "puysegur"}.get(name.lower(), name.lower())); n0   # spelling differs between files
    n0 += len(t)
    if r is None: missing.append(name); r = {}
    big = np.ptp(v[:, :2], axis=0).max() > 300_000        # subduction interfaces need more detail than planar faults
    p, q = simplify(v, t, max(16, int(len(t) * (.6 if big else .07))))
    parts.append((dict(name=r.get("Name") or name, slip=num(r.get("SR_pref")), lo=num(r.get("SR_min")), hi=num(r.get("SR_max")), sense=r.get("Dom_sense"), dip=num(r.get("Dip_pref"))), p, q))
print(len(parts), "faults,", n0, "triangles in; unmatched:", missing)
s = np.array([p[0]["slip"] for p in parts if p[0]["slip"]]); print("slip mm/yr", s.min(), np.percentile(s, [5, 50, 95]), s.max(), "none:", len(parts) - len(s))
write_mesh("faults/cfm", parts, {})
# Check: the Wellington Fault runs through the city.
e, n = to_nztm.transform(*LANDMARKS["Wellington"])
for a, p, q in parts:
    if "wellington" in a["name"].lower(): print(a["name"], "nearest vertex to Wellington CBD %.1f km" % (np.hypot(p[:, 0] - e, p[:, 1] - n).min() / 1000))
