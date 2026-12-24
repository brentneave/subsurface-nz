"""Report the distance from original vertices to the simplified, quantised meshes that the site serves."""
import gzip, json, sys, zipfile, numpy as np, trimesh
from common import OUT, RAW
from tsurf import parse
def served(p):
    m = json.load(open(OUT / (p + ".json"))); b = gzip.decompress((OUT / (p + ".bin")).read_bytes())
    lo, hi = np.array(m["lo"]) * 1000, np.array(m["hi"]) * 1000
    v = np.frombuffer(b, "<u2", m["nv"] * 3).reshape(-1, 3) / 65535 * (hi - lo) + lo
    t = np.frombuffer(b, "<u4", offset=len(b) - m["nt"] * 12).reshape(-1, 3)
    return m, v, t
def report(label, src, path, step):
    m, v, t = served(path); out = []; rng = np.random.default_rng(0)
    for i, (name, p, _) in enumerate(src):
        if i % step and name != "Hikurangi": continue
        q = m["parts"][i]; f = t[q["t"][0]:sum(q["t"])]
        s = p[rng.choice(len(p), min(1500, len(p)), False)]
        d = trimesh.proximity.closest_point(trimesh.Trimesh(v, f, process=False), s)[1]
        out.append((name, np.median(d), np.percentile(d, 95), d.max()))
    a = np.array([o[1:] for o in out]); w = out[int(a[:, 1].argmax())]
    print(f"{label}: {len(out)} parts; median error {np.median(a[:,0]):.1f} m, typical 95th pct {np.median(a[:,1]):.1f} m; worst part {w[0]}: 95th pct {w[2]:.0f} m, max {w[3]:.0f} m")
    for o in out:
        if o[0] == "Hikurangi": print("  Hikurangi", [round(x) for x in o[1:]])
if __name__ == "__main__":
    report("faults", parse(zipfile.ZipFile(RAW / "cfm/NZ_CFM_v1_0_Tsurf.zip").read("Tsurf_combined/NZ_CFM_v1_0.ts").decode("latin-1")), "faults/cfm", 12)
    for key, z, units in (("pukekohe", "gm12/3d.zip", ["undiff_Kaihu_group", "South_Auckland_Volcanic_Field", "Takaanini_Formation", "Otahuhu_Member", "Maui_Supergroup", "Te_Kuiti_Group", "Murihiku_Dun_Mountain_Maitai_terranes", "Waipapa_Group"]),
                          ("napier", "gm7/3d.zip", ["Heretaunga_Formation", "Maraekakaho_Formation", "EarlyMiddle_Pleistocene", "Paleocene_EarlyPleistocene"])):
        a = zipfile.ZipFile(RAW / z)
        report(key, (next(parse(a.read(next(n for n in a.namelist() if f"_{u}_vo" in n and n.endswith(".ts"))).decode("latin-1"))) for u in units), f"geology/{key}", 1)
