"""Fetch the raw sources into raw/ (git-ignored). All are open downloads: no login, form or order.
data.gns.cri.nz refuses scripted Python clients, so its two files are listed for download in a browser."""
import io, shutil, struct, sys, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor
from common import RAW

GNS = "https://www.gns.cri.nz/assets/Data-and-Resources/Download-files/Community-Hazard-Model/"
GEO = "https://data.gns.cri.nz/rgmad/downloads/Geology/"
FILES = {
    "velocity/vlnzw2p3dnxyzltln.tbl.txt": "https://zenodo.org/records/13799996/files/vlnzw2p3dnxyzltln.tbl.txt",
    "cfm/NZ_CFM_v1_0_Tsurf.zip": GNS + "NZ_CFM_v1_0_Tsurf.zip",
    "cfm/NZ_CFM_v1_0.xlsx": GNS + "NZ_CFM_v1_0.xlsx",
    "california/geometry.flt": "https://zenodo.org/records/5542222/files/geometry.flt",
    "california/catalog_m6.5.csv": "https://zenodo.org/records/5542222/files/catalog_m6.5.csv",
    "california/cfm7.zip": "https://zenodo.org/records/13685611/files/CFM7.0_release_2024.zip",
    "world/gem_active_faults_harmonized.geojson": "https://raw.githubusercontent.com/GEMScienceTools/gem-global-active-faults/master/geojson/gem_active_faults_harmonized.geojson",
    "world/QuakeRates-v1.1.0.zip": "https://zenodo.org/api/records/4131308/files/griffij/QuakeRates-v1.1.0.zip/content",
}
BROWSER = {
    "gm12/3d.zip": GEO + "NZL_GNS_GM12_Pukekohe/NZL_GNS_GM12a_Pukekohe_3D_Geology/NZL_GNS_GM12a_3D_Surfaces.zip",
    "gm7/3d.zip": GEO + "NZL_GNS_GM7_NapierHastings/NZL_GNS_GM7b_NapierHastings_3D_Geology/NZL_GNS_GM7b_3D_Surfaces.zip",
}
GEBCO = "https://dap.ceda.ac.uk/bodc/gebco/global/gebco_2026/ice_surface_elevation/geotiff/gebco_2026_geotiff.zip?download=1"

RSQSIM = "https://zenodo.org/records/15734819/files/whole_anz_rsqsim.zip"
# Members of other large archives: folder in raw/, archive, folder in the archive, files.
MEMBERS = [
    ("spain", "https://zenodo.org/records/11108875/files/Codes_data.zip", "Codes_data/EBSZ/Simulation_models/cat-21/", ["EBSZ_21.eList", "EBSZ_21.pList", "EBSZ_21.dList", "eqs.EBSZ.out", "EBSZ_modif2.flt"]),
    ("italy", "https://zenodo.org/records/17423514/files/catalogues_v2.zip", "catalogues/12_l1/", ["italy.eList", "italy.pList", "italy.dList", "eqs.italy.out", "Nodes_RSQSim_300.flt"]),
]
CALIFORNIA = "https://zenodo.org/records/5542222/files/catalog."


class HttpFile(io.RawIOBase):
    """Seekable view of a remote file, so single members of a large zip can be read."""
    def __init__(self, url):
        self.url, self.pos = url, 0
        self.size = int(self._get(0, 0).headers["Content-Range"].split("/")[1])
    def _get(self, a, b): return urllib.request.urlopen(urllib.request.Request(self.url, headers={"Range": f"bytes={a}-{b}"}), timeout=90)
    def seekable(self): return True
    def readable(self): return True
    def tell(self): return self.pos
    def seek(self, o, w=0):
        self.pos = o if w == 0 else self.pos + o if w == 1 else self.size + o
        return self.pos
    def readinto(self, b):
        if self.pos >= self.size: return 0
        d = self._get(self.pos, min(self.pos + len(b), self.size) - 1).read()
        b[:len(d)] = d; self.pos += len(d)
        return len(d)


def save(item):
    path, url = RAW / item[0], item[1]
    if path.exists(): return
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".part")
    with urllib.request.urlopen(url, timeout=90) as a, open(tmp, "wb") as b: shutil.copyfileobj(a, b, 1 << 20)
    tmp.rename(path); print("saved", path)


def gebco(part):
    out = RAW / "gebco" / f"gebco_2026_{part}_geotiff.tif"
    if out.exists(): return
    out.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(io.BufferedReader(HttpFile(GEBCO), 8 << 20)) as z:
        tmp = out.with_suffix(".part")
        with z.open(out.name) as a, open(tmp, "wb") as b: shutil.copyfileobj(a, b, 8 << 20)
    tmp.rename(out); print("saved", out)


def rsqsim(name):
    """One member of the 1.9 GB simulation archive; simulation.py needs five of them, about 430 MB compressed."""
    out = RAW / "rsqsim" / name
    if out.exists(): return
    out.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(io.BufferedReader(HttpFile(RSQSIM), 8 << 20)) as z:
        tmp = out.with_suffix(".part")
        with z.open("whole_anz_rsqsim/" + name) as a, open(tmp, "wb") as b: shutil.copyfileobj(a, b, 8 << 20)
    tmp.rename(out); print("saved", out)


def member(item):
    folder, url, inside, name = item; out = RAW / folder / name
    if out.exists(): return
    out.parent.mkdir(parents=True, exist_ok=True); tmp = out.with_name(name + ".part")
    with zipfile.ZipFile(io.BufferedReader(HttpFile(url), 4 << 20)) as z, z.open(inside + name) as a, open(tmp, "wb") as b: shutil.copyfileobj(a, b, 4 << 20)
    tmp.rename(out); print("saved", out)


def california(start=300_000, years=10_000):
    """Rows of the 5 GB event lists that fall in one time window. The lists are in time order, so the window is found by bisection."""
    names = {"eList": 4, "pList": 4, "dList": 8}
    if all((RAW / f"california/window.{k}").exists() for k in names): return
    t = HttpFile(CALIFORNIA + "tList")
    def row(year):
        a, b = 0, t.size // 8
        while a < b:
            c = (a + b) // 2; t.seek(c * 8)
            if struct.unpack("<d", t.read(8))[0] < year * 365.25 * 86400: a = c + 1
            else: b = c
        return a
    i, j = row(start), row(start + years)
    for k, s in names.items():
        f = io.BufferedReader(HttpFile(CALIFORNIA + k), 4 << 20); f.seek(i * s); (RAW / f"california/window.{k}").write_bytes(f.read((j - i) * s))
    print("saved California rows", i, "to", j)


if __name__ == "__main__":
    with ThreadPoolExecutor(4) as p:
        list(p.map(save, FILES.items())); list(p.map(gebco, [f"{a}_{b}" for a in ("n0.0_s-90.0", "n90.0_s0.0") for b in ("w-180.0_e-90.0", "w-90.0_e0.0", "w0.0_e90.0", "w90.0_e180.0")]))
        list(p.map(member, [(d, u, i, n) for d, u, i, names in MEMBERS for n in names]))
    california()
    with ThreadPoolExecutor(5) as p:
        list(p.map(rsqsim, ["whole_nz_faults_2500_tapered_slip.flt", *(f"whole_nz_catalogue_{k}" for k in ("catalogue.csv", "events.npy", "patches.npy", "slip.npy"))]))
    missing = {k: u for k, u in BROWSER.items() if not (RAW / k).exists()}
    for k, u in missing.items(): print(f"Download in a browser:\n  {u}\n  and save as {RAW / k}")
    if missing: sys.exit(1)
