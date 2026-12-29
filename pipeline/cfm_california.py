"""SCEC Community Fault Model 7.0, preferred set (doi:10.5281/zenodo.13685611, BSD 3-clause) -> fault surfaces for California."""
import io, zipfile, numpy as np, openpyxl
from pyproj import Transformer
from common import RAW
from regions import REGIONS
from tsurf import parse, simplify, write_mesh

z = zipfile.ZipFile(RAW / "california/cfm7.zip")
rows = openpyxl.load_workbook(io.BytesIO(z.read("doc/CFM7.0_Metadata.xlsx")), data_only=True)["CFM7.0 Preferred"].iter_rows(min_row=2, values_only=True)
table = {r[0]: r for r in rows if r[0] and r[7]}
SENSE = {"rlss": "right-lateral strike-slip", "llss": "left-lateral strike-slip", "r": "reverse", "n": "normal", "th": "thrust", "orln": "oblique right-lateral normal", "orlr": "oblique right-lateral reverse",
         "olln": "oblique left-lateral normal", "ollr": "oblique left-lateral reverse"}
to = Transformer.from_crs("EPSG:26711", REGIONS["california"]["crs"], always_xy=True)
parts, missing, n0, codes = [], [], 0, set()
for f in sorted(n for n in z.namelist() if n.startswith("obj/preferred/2000m/") and n.endswith(".ts")):
    key = f.split("/")[-1][:-3].removesuffix("_2000m"); r = table.get(key)
    if r is None: missing.append(key)
    for _, v, t in parse(z.read(f).decode("latin-1")):
        n0 += len(t); v[:, 0], v[:, 1] = to.transform(v[:, 0], v[:, 1]); p, q = simplify(v, t, max(16, int(len(t) * .35)))
        code = str(r[14]).strip() if r else ""; codes.add(code)
        parts.append((dict(name=(r[7] if r else key.split("-")[3].replace("_", " ")), slip=None, sense=SENSE.get(code), dip=r[11] if r else None), p, q))
print(len(parts), "surfaces,", n0, "triangles in; not in the table:", missing, "| senses:", codes, "| without a sense:", sum(p[0]["sense"] is None for p in parts))
write_mesh("california/cfm", parts, {})
