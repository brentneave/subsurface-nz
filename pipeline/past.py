"""Recorded large earthquakes and dated eruptions -> src/past.json, with positions in NZTM km.

Earthquakes: moment magnitude 7.0 or more inside the map, from Wikipedia's "List of earthquakes in New Zealand" (read 29 December 2026).
Eruptions: the ages of Lowe et al. (2013, doi:10.1016/j.quascirev.2012.11.022) up to 20,000 years ago, except Tuhua, which uses the
later age in Hopkins et al. (2021, doi:10.5194/gchron-3-465-2021). Tarawera 1886 is a historical date. Volcano positions are approximate.
"""
import json
from common import ROOT, to_nztm

QUAKES = """1848|Marlborough|7.8|-41.89|173.60
1855|Wairarapa|8.2|-41.198|175.20
1863|Hawke's Bay|7.5|-40.00|176.50
1868|Cape Farewell|7.2|-40.20|173.00
1888|North Canterbury|7.1|-42.59|172.55
1904|Cape Turnagain|7.2|-40.40|176.40
1914|Bay of Plenty|7.3|-37.50|176.50
1929|Arthur's Pass|7.0|-42.83|171.83
1929|Murchison|7.7|-41.69|172.20
1931|Hawke's Bay|7.8|-39.29|177.00
1931|Hawke's Bay aftershock|7.2|-39.55|177.31
1934|Pahīatua|7.4|-40.54|176.29
1938|Charles Sound|7.1|-44.99|167.00
1939|Fiordland|7.0|-45.00|167.50
1942|Wairarapa, June|7.1|-40.96|175.69
1942|Wairarapa, August|7.0|-41.01|175.52
1945|Puysegur Bank|7.0|-47.47|166.12
1947|Offshore Poverty Bay|7.1|-38.85|178.80
1947|Offshore Tolaga Bay|7.1|-38.42|178.87
1953|Bay of Plenty|7.2|-37.59|176.48
1968|Īnangahua|7.1|-41.75|172.04
1979|Puysegur Trench|7.3|-46.70|166.03
1995|Offshore East Cape|7.5|-37.65|179.49
2001|North-east of East Cape|7.1|-36.98|179.16
2003|Fiordland|7.2|-45.19|166.83
2004|Puysegur Trench|7.0|-46.57|165.08
2009|Dusky Sound|7.8|-45.76|166.58
2010|Darfield (Canterbury)|7.0|-43.52|172.16
2016|Te Araroa|7.1|-37.01|179.63
2016|Kaikōura|7.8|-42.757|173.077
2021|East Cape|7.1|-37.42|-179.54"""
VOLCANO = {"Ōkataina": (-38.22, 176.50), "Taupō": (-38.80, 175.95), "Tūhua / Mayor Island": (-37.29, 176.25), "Tongariro": (-39.20, 175.60), "Taranaki": (-39.30, 174.06)}
# name | volcano | years before 1950 | uncertainty in years (95%)
ERUPTIONS = """Rerewhakaaitu|Ōkataina|17496|462
Rotorua|Ōkataina|15635|412
Waiohau|Ōkataina|14009|155
Konini|Taranaki|11880|183
Okupata|Tongariro|11767|192
Karapiti|Taupō|11460|172
Poronui|Taupō|11170|115
Ōpepe|Taupō|9991|160
Rotomā|Ōkataina|9423|120
Mamaku|Ōkataina|7940|257
Tūhua|Tūhua / Mayor Island|7637|100
Whakatāne|Ōkataina|5526|145
Unit K|Taupō|5111|210
Stent|Taupō|4322|112
Waimihia|Taupō|3401|108
Whakaipo|Taupō|2800|60
Mapara|Taupō|2059|118
Taupō|Taupō|1718|10
Kaharoa|Ōkataina|636|12
Tarawera|Ōkataina|64|0"""

km = lambda la, lo: [round(float(v) / 1000, 1) for v in to_nztm.transform(lo, la)]
out = []
for l in QUAKES.splitlines():
    y, name, m, la, lo = l.split("|"); out.append(dict(kind="quake", age=1950 - int(y), name=name, mag=float(m), at=km(float(la), float(lo))))
for l in ERUPTIONS.splitlines():
    name, v, a, u = l.split("|"); out.append(dict(kind="eruption", age=int(a), pm=int(u), name=name, volcano=v, at=km(*VOLCANO[v])))
out.sort(key=lambda e: -e["age"])
assert all(900 <= e["at"][0] <= 2400 and 4400 <= e["at"][1] <= 6300 for e in out)
(ROOT / "src/past.json").write_text("[\n" + ",\n".join(json.dumps(e, ensure_ascii=False) for e in out) + "\n]\n")
print(sum(e["kind"] == "quake" for e in out), "earthquakes,", sum(e["kind"] == "eruption" for e in out), "eruptions")
