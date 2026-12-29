"""Dated prehistoric earthquakes from QuakeRates v1.1.0 (Griffin and others, doi:10.5281/zenodo.4131308, CC BY 4.0) -> src/paleo.json, by map region.

Each fault has a params file ("name = literal" lines) and a table of event dates with uncertainties, or an OxCal export.
Kept: faults with a stated position and published dates, and events of the past 20,000 years. Positions are map km.
"""
import ast, csv, io, json, zipfile
from collections import defaultdict
import numpy as np
from common import RAW, ROOT
from regions import REGIONS, project

NAMES = """AlaskaPWSCopper|Alaska megathrust, Prince William Sound–Copper River
AlpineHokuriCk|Alpine Fault, Hokuri Creek
AlpineSouthWestland|Alpine Fault, South Westland
AwatereEast|Awatere Fault, east
Bree|Bree fault scarp, Belgium
Cadell|Cadell Fault, Australia
CascadiaNth|Cascadia megathrust, north
CascadiaSth|Cascadia megathrust, south
Cascadia|Cascadia megathrust
ChileMargin|Chile megathrust, south-central
CloudyFault|Cloudy Fault
DaqingshanPiedmontHohhot|Daqingshan fault, Hohhot
DeadSeaBeteiha|Dead Sea Fault, Beteiha
DeadSeaJordan|Dead Sea Fault, Jordan Valley
DeadSeaQatar|Dead Sea Fault, Qatar trench (Wadi Araba)
DeadSeaTaybeh|Dead Sea Fault, Taybeh
DeadSeaYammouneh|Dead Sea Fault, Yammouneh
EastKunlunKusaihu|East Kunlun Fault, Kusai Hu
EastKunlunXidatan|East Kunlun Fault, Xidatan
Elashan|Elashan Fault
ElsinoreTemecula|Elsinore Fault, Temecula
FatigueWash|Fatigue Wash fault, Nevada
Futugawa|Futagawa Fault, Kumamoto
GarlockElPasoPeaks|Garlock Fault, El Paso Peaks
GarlockTwinLakes|Garlock Fault, Twin Lakes
GulangTianqiaogou|Gulang Fault, Tianqiaogou
HaiyuanMiddle|Haiyuan Fault, middle
HaywardTysons|Hayward Fault, Tyson’s Lagoon
HelanshanEasternPiedmont|Helanshan eastern piedmont fault
HopeConway|Hope Fault, Conway
Hope|Hope Fault, Hurunui
Hyden|Hyden Fault, Australia
Irpinia|Irpinia Fault, Italy
JavonCanyon|Javon Canyon fault
Kiri|Kiri Fault
Lachlan|Lachlan Fault
LakeEdgar|Lake Edgar Fault, Tasmania
LangshanPiedmontXibulongEast|Langshan piedmont fault, Xibulong East
Lenglongling|Lenglongling Fault
LomaBlanca|Loma Blanca fault, New Mexico
Mangatete|Mangatete Fault
NankaiTrough|Nankai Trough megathrust
NewGuinea|Ramu–Markham zone, Huon Peninsula
NorthAnatolianCukurcimen|North Anatolian Fault, Çukurçimen
NorthAnatolianElmacik|North Anatolian Fault, Elmacık
NorthAnatolianGunalan|North Anatolian Fault, Günalan
NorthAnatolianKavakkoy|North Anatolian Fault, Kavakköy
NorthAnatolianLakeLadik|North Anatolian Fault, Lake Ladik
NorthAnatolianYaylabeli|North Anatolian Fault, Yaylabeli
Okaya|Itoigawa–Shizuoka line, Okaya
Paeroa|Paeroa Fault
Pasuruan|Pasuruan Fault, Java
Pihama|Pihama Fault
PortersPassEast|Porters Pass Fault, east
QilianshanLaohushan|Laohushan Fault
Rangipo|Rangipo Fault
Reelfoot|Reelfoot Fault, New Madrid
RockyValley|Rock Valley fault, Nevada
Rotoitipakau|Rotoitipakau Fault
SanAndreasBigBend|San Andreas Fault, Big Bend
SanAndreasBurro|San Andreas Fault, Burro Flats
SanAndreasCarizzo|San Andreas Fault, Carrizo Plain
SanAndreasCoachella|San Andreas Fault, Coachella
SanAndreasMendocino|San Andreas Fault, Mendocino
SanAndreasPalletCk|San Andreas Fault, Pallett Creek
SanAndreasPittman|San Andreas Fault, Pitman Canyon
SanAndreasThousandPalms|San Andreas Fault, Thousand Palms
SanAndreasWrightwood|San Andreas Fault, Wrightwood
SanJacintoHogLake|San Jacinto Fault, Hog Lake
SanJacintoMysticLake|San Jacinto Fault, Mystic Lake
SertengPiedmontWujia|Serteng piedmont fault, Wujia
Snowden|Snowden Fault
SolitarioCanyon|Solitario Canyon fault, Nevada
StagecoachRoad|Stagecoach Road fault, Nevada
SumatraMentawai|Sumatra megathrust, Mentawai
Tanna|Tanna Fault
TetonLakes|Teton Fault, Wyoming (lakes)
Vernon|Vernon Fault
WairarapaSouth|Wairarapa Fault, south
Wairau|Wairau Fault
WasatchBrigham|Wasatch Fault, Brigham City
WasatchNephi|Wasatch Fault, Nephi
WasatchWeber|Wasatch Fault, Weber
Whirinaki|Whirinaki Fault
WindyWash|Windy Wash fault, Nevada
WulashanPiedmontHeshunzhuangBotou|Wulashan piedmont fault, Heshunzhuang–Baotou
WulashanPiedmontJinmiaoziHeshuzhuang|Wulashan piedmont fault, Jinmiaozi–Heshunzhuang
WutaiNorthPiedmont|Wutai north piedmont fault
Xorkoli|Altyn Tagh Fault, Xorkoli
Zemuhe|Zemuhe Fault
ZhongweiTongxin|Zhongwei–Tongxin Fault"""
NAMES = dict(l.split("|") for l in NAMES.splitlines())
OLDEST = 20_000
# Ages in the Nicol 2016 tables count back from 2010, not 1950: only then do their three exact ages fall on the
# Marlborough 1848, Wairarapa 1855 and Edgecumbe 1987 earthquakes.
FROM_2010 = "_Nicol_2016"

z = zipfile.ZipFile(RAW / "world/QuakeRates-v1.1.0.zip"); root = z.namelist()[0]
read = lambda p: z.read(root + p).decode("utf-8-sig", "replace")


def table(text, sigma):
    """(age before 1950, 95% half-width), following the conventions in QuakeRates' own reader."""
    head, *body = [l.split() for l in text.splitlines() if l.strip()]
    for r in body:
        a, b = float(r[0]), float(r[1])
        if head[0] == "Age": yield a, abs(b) * 2 / sigma
        elif head[0] == "Date": yield 1950 - a, abs(b) * 2 / sigma
        elif head[0] == "Age1": yield (a + b) / 2, abs(a - b) / sigma
        elif head[0] == "Date1": yield 1950 - (a + b) / 2, abs(a - b) / sigma
        else: raise ValueError(head)


def oxcal(text, events):
    """Mean and two standard deviations of each event's posterior; columns are index, op, name, z, type, value (year), probability."""
    d = defaultdict(list)
    for r in csv.reader(io.StringIO(text)):
        if len(r) == 7 and r[2] in events and [r[1], r[4]] == list(events[r[2]]): d[r[2]].append((float(r[5]), float(r[6])))
    for k in events:
        y, p = np.array(d[k]).T; m = np.average(y, weights=p); yield 1950 - m, 2 * np.average((y - m) ** 2, weights=p) ** .5


if __name__ == "__main__":
    out, sites, skipped = [], 0, []
    for f in sorted(n for n in z.namelist() if n.startswith(root + "params/") and n.count("/") == 2 and n.endswith(".txt")):
        p = {k.strip(): ast.literal_eval(v.strip()) for k, v in (l.split("=", 1) for l in read(f[len(root):]).splitlines() if "=" in l)}
        stem = f.split("/")[-1][:-4]; key, *who = stem.replace("_simple", "").split("_")
        if "location" not in p or "unpub" in stem: skipped.append(stem); continue
        year = who[-1]; who = [w for w in who[:-1] if not w.isdigit() and w not in ("Altyn", "Tagh")][0]
        text = read("data/" + p["filename"].split("/")[-1])
        got = list(oxcal(text, p["events"])) if p["chron_type"] == "OxCal" else list(table(text, p["sigma_level"]))
        if FROM_2010 in stem: got = [(a - 60, u) for a, u in got]
        sites += 1
        for age, u in got:
            if age <= OLDEST: out.append(dict(kind="quake", age=round(age), pm=round(u), name=NAMES[key], ref=f"{who} and others, {year}", at=[round(float(x), 3) for x in p["location"]]))
    out.sort(key=lambda e: (-e["age"], e["name"]))
    maps = {}
    recorded = {(1950 - e["age"]) for e in json.loads((ROOT / "src/past.json").read_text()) if e["kind"] == "quake"}
    for k in ("world", "california", "nz"):
        t, (e0, e1, n0, n1), maps[k] = project(k), REGIONS[k]["bounds"], []
        for e in out:
            x, y = (round(v / 1000, 1) for v in t.transform(*e["at"]))
            if k == "nz" and e["pm"] == 0 and 1950 - e["age"] in recorded: continue   # already in past.json, with a magnitude
            if e0 <= x <= e1 and n0 <= y <= n1: maps[k].append({**e, "at": [x, y]})
    (ROOT / "src/paleo.json").write_text("{\n" + ",\n".join(f'"{k}": [\n' + ",\n".join(json.dumps(e, ensure_ascii=False) for e in v) + "\n]" for k, v in maps.items()) + "\n}\n")
    print({k: (len(v), len({e["name"] for e in v}), sorted({e["name"] for e in v}) if k != "world" else "") for k, v in maps.items()})
    print(sites, "faults read,", len({e["name"] for e in out}), "with events kept,", len(out), "events; left out:", len(skipped), skipped)
    print("youngest", out[-1], "future dates:", sum(e["age"] < -76 for e in out))
