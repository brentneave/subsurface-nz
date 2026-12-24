"""GNS 3D geological models (Pukekohe GM12a, Napier-Hastings GM7b): closed GOCAD unit volumes, NZTM metres.

Each unit becomes a simplified mesh (for the 3D view) and part of a voxel grid of unit numbers (to fill sections).
Voxels come from the full-resolution meshes: vertical rays are cast through each closed volume.
"""
import zipfile, numpy as np, numba
from common import RAW, write_bin, write_json
from tsurf import parse, simplify, write_mesh

MODELS = {   # youngest first; names follow the GNS file metadata
    "pukekohe": dict(zip="gm12/3d.zip", dx=125, dz=10, tris=70000, units=[
        ("undiff_Kaihu_group", "Undifferentiated Kaihu Group"), ("South_Auckland_Volcanic_Field", "South Auckland Volcanic Field"),
        ("Takaanini_Formation", "Takaanini Formation"), ("Otahuhu_Member", "Ōtāhuhu Member"), ("Maui_Supergroup", "Māui Supergroup"),
        ("Te_Kuiti_Group", "Te Kuiti Group"), ("Murihiku_Dun_Mountain_Maitai_terranes", "Murihiku and Dun Mountain–Maitai terranes"), ("Waipapa_Group", "Waipapa Group")]),
    "napier": dict(zip="gm7/3d.zip", dx=150, dz=8, tris=90000, units=[
        ("Heretaunga_Formation", "Heretaunga Formation"), ("Maraekakaho_Formation", "Maraekakaho Formation"),
        ("EarlyMiddle_Pleistocene", "Early to Middle Pleistocene"), ("Paleocene_EarlyPleistocene", "Paleocene to Early Pleistocene")]),
}


@numba.njit(cache=True)
def fill(vol, unit, P, T, x0, y0, z0, dx, dz):
    nz, ny, nx = vol.shape
    M = 64; cnt = np.zeros((ny, nx), np.int32); zc = np.zeros((ny, nx, M))
    for k in range(len(T)):
        a, b, c = P[T[k, 0]], P[T[k, 1]], P[T[k, 2]]
        det = (b[0]-a[0])*(c[1]-a[1]) - (c[0]-a[0])*(b[1]-a[1])
        if det == 0: continue
        i0 = max(0, int(np.ceil((min(a[0], b[0], c[0])-x0)/dx))); i1 = min(nx-1, int(np.floor((max(a[0], b[0], c[0])-x0)/dx)))
        j0 = max(0, int(np.ceil((min(a[1], b[1], c[1])-y0)/dx))); j1 = min(ny-1, int(np.floor((max(a[1], b[1], c[1])-y0)/dx)))
        for j in range(j0, j1+1):
            for i in range(i0, i1+1):
                x = x0+i*dx; y = y0+j*dx
                u = ((x-a[0])*(c[1]-a[1]) - (c[0]-a[0])*(y-a[1]))/det; v = ((b[0]-a[0])*(y-a[1]) - (x-a[0])*(b[1]-a[1]))/det
                if u >= 0 and v >= 0 and u+v <= 1 and cnt[j, i] < M:
                    zc[j, i, cnt[j, i]] = a[2]+u*(b[2]-a[2])+v*(c[2]-a[2]); cnt[j, i] += 1
    odd = 0
    for j in range(ny):
        for i in range(nx):
            n = cnt[j, i]
            if n % 2: odd += 1
            s = np.sort(zc[j, i, :n])
            for m in range(0, n-1, 2):
                for k in range(max(0, int(np.ceil((s[m]-z0)/dz))), min(nz-1, int(np.floor((s[m+1]-z0)/dz)))+1): vol[k, j, i] = unit
    return odd


for key, m in MODELS.items():
    z = zipfile.ZipFile(RAW / m["zip"]); names = z.namelist(); meshes = []
    for tag, title in m["units"]:
        f = [n for n in names if f"_{tag}_vo" in n and n.endswith(".ts")]; assert len(f) == 1, (tag, f)
        _, v, t = next(parse(z.read(f[0]).decode("latin-1"))); meshes.append((title, v, t))
    V = np.vstack([v for _, v, _ in meshes]); lo, hi = V.min(0), V.max(0)
    # sample at cell centres nudged off round numbers so rays do not pass exactly through mesh edges
    x0, y0 = lo[0] + m["dx"]/2 + .137, lo[1] + m["dx"]/2 + .291
    nx, ny, nz = int((hi[0]-lo[0])//m["dx"]), int((hi[1]-lo[1])//m["dx"]), int(np.ceil((hi[2]-lo[2])/m["dz"])) + 1
    vol = np.zeros((nz, ny, nx), np.uint8)
    for i in reversed(range(len(meshes))):
        title, v, t = meshes[i]; before = (vol > 0).sum()
        odd = fill(vol, i + 1, v, t.astype(np.int64), x0, y0, lo[2], m["dx"], m["dz"])
        print(f"{key}: {title}: {len(t)} triangles, open columns {odd}/{nx*ny}, new voxels {(vol > 0).sum() - before}, total {(vol == i+1).sum()}")
    print(key, "grid", vol.shape, "bytes", write_bin(f"geology/{key}_vox.bin", vol[::-1]))
    parts = [(dict(name=title), *simplify(v, t, max(400, int(m["tris"] * len(t) / sum(len(q[2]) for q in meshes))))) for title, v, t in meshes]
    top = lo[2] + (nz - 1) * m["dz"]
    write_mesh(f"geology/{key}", parts, dict(vox=dict(nx=nx, ny=ny, z=[(top - k*m["dz"]) / 1000 for k in range(nz)], e0=x0/1000, n0=y0/1000, dx=m["dx"]/1000, dy=m["dx"]/1000, vmin=1, vmax=255, units=[u[1] for u in m["units"]])))
