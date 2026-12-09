"""Build December 2024 workplace comparisons from CBS 83582NED, SBI 2008 sections A–S."""
import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

DATA = Path(__file__).resolve().parents[1] / "data"
BASE = "https://opendata.cbs.nl/ODataApi/odata/83582NED/TypedDataSet"
SECTORS = {
    "301000":"Agriculture, forestry and fishing", "305700":"Mining and quarrying",
    "307500":"Manufacturing", "346600":"Energy supply", "348000":"Water supply and waste management",
    "350000":"Construction", "354200":"Wholesale and retail trade", "383100":"Transport and storage",
    "389100":"Accommodation and food services", "391600":"Information and communication",
    "396300":"Financial services", "402000":"Real estate", "403300":"Professional, scientific and technical services",
    "410200":"Administrative and support services", "417400":"Public administration", "419000":"Education",
    "422400":"Health and social work", "428100":"Arts, entertainment and recreation", "435500":"Other services",
}
ALIASES = {"Bergen (L.)":"Bergen (L)", "Bergen (NH.)":"Bergen (NH)", "Hengelo (O.)":"Hengelo (O)",
           "Beek (L.)":"Beek", "Laren (NH.)":"Laren", "Rijswijk (ZH.)":"Rijswijk",
           "Middelburg (Z.)":"Middelburg", "Stein (L.)":"Stein"}


def fetch(prefix):
    query = {"$filter":f"Perioden eq '2024JJ00' and startswith(RegioS,'{prefix}')"}
    url = BASE+"?"+urlencode(query)
    while url:
        with urlopen(url,timeout=60) as response:
            page = json.load(response)
        yield from page["value"]
        url = page.get("odata.nextLink")


def main():
    towns = {r[1] for r in json.loads((DATA/"towns.json").read_text())}
    regions = json.loads((DATA/"cbs/municipalities.json").read_text())["features"]
    names = {p["code"]:ALIASES.get(p["name"],p["name"]) for p in (f["properties"] for f in regions)}
    counts = {}
    for prefix in ["NL01", *sorted({code[:4] for code in names})]:
        for row in fetch(prefix):
            code = row["RegioS"].strip()
            sector = row["BedrijfstakkenBranchesSBI2008"].strip()
            value = row["BanenVanWerknemersInDecember_1"]
            if value is not None:
                counts.setdefault(code,{})[sector] = round(value*1000)
    national = counts["NL01"]
    totals = "T001081"
    result = {}
    for code,name in names.items():
        local = counts[code]
        eligible = [s for s in SECTORS if local.get(s,0)>0 and national[s]>0]
        # The local and national totals are constant across sectors and cancel in the ranking.
        best = max(eligible,key=lambda s:(local[s]/national[s],local[s]))
        featured = {best:local[best]}
        if name in ("Rotterdam","Delft"):
            pilot = "383100" if name=="Rotterdam" else "419000"
            featured[pilot] = local[pilot]
        result[name] = dict(total=local[totals],best=best,jobs=featured,missing=sum(s not in local for s in SECTORS))
    assert towns==result.keys() and all(v["total"]>0 for v in result.values())
    output = dict(nationalTotal=national[totals],sectors={s:[name,national[s]] for s,name in SECTORS.items()},
                  municipalities=result)
    (DATA/"employment.json").write_text(json.dumps(output,ensure_ascii=False,separators=(",",":")))


if __name__=="__main__":
    main()
