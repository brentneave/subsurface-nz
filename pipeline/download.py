"""Fetch the raw sources into raw/ (git-ignored). All are open downloads: no login, form or order.
data.gns.cri.nz refuses scripted Python clients, so its two files are listed for download in a browser."""
import io, shutil, sys, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor
from common import RAW

GNS = "https://www.gns.cri.nz/assets/Data-and-Resources/Download-files/Community-Hazard-Model/"
GEO = "https://data.gns.cri.nz/rgmad/downloads/Geology/"
FILES = {
    "velocity/vlnzw2p3dnxyzltln.tbl.txt": "https://zenodo.org/records/13799996/files/vlnzw2p3dnxyzltln.tbl.txt",
    "cfm/NZ_CFM_v1_0_Tsurf.zip": GNS + "NZ_CFM_v1_0_Tsurf.zip",
    "cfm/NZ_CFM_v1_0.xlsx": GNS + "NZ_CFM_v1_0.xlsx",
}
BROWSER = {
    "gm12/3d.zip": GEO + "NZL_GNS_GM12_Pukekohe/NZL_GNS_GM12a_Pukekohe_3D_Geology/NZL_GNS_GM12a_3D_Surfaces.zip",
    "gm7/3d.zip": GEO + "NZL_GNS_GM7_NapierHastings/NZL_GNS_GM7b_NapierHastings_3D_Geology/NZL_GNS_GM7b_3D_Surfaces.zip",
}
GEBCO = "https://dap.ceda.ac.uk/bodc/gebco/global/gebco_2026/ice_surface_elevation/geotiff/gebco_2026_geotiff.zip?download=1"

RSQSIM = "https://zenodo.org/records/15734819/files/whole_anz_rsqsim.zip"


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
    out = RAW / "gebco" / f"gebco_2026_n0.0_s-90.0_{part}_geotiff.tif"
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


if __name__ == "__main__":
    with ThreadPoolExecutor(4) as p:
        list(p.map(save, FILES.items())); list(p.map(gebco, ["w90.0_e180.0", "w-180.0_e-90.0"]))
    with ThreadPoolExecutor(5) as p:
        list(p.map(rsqsim, ["whole_nz_faults_2500_tapered_slip.flt", *(f"whole_nz_catalogue_{k}" for k in ("catalogue.csv", "events.npy", "patches.npy", "slip.npy"))]))
    missing = {k: u for k, u in BROWSER.items() if not (RAW / k).exists()}
    for k, u in missing.items(): print(f"Download in a browser:\n  {u}\n  and save as {RAW / k}")
    if missing: sys.exit(1)
