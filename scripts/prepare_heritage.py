"""Attach RCE mills to BAG settlements and reclaimed lakes to land hex centres."""
import json
import math
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen
from shapely import STRtree, make_valid
from shapely.geometry import Point, shape

DATA = Path(__file__).resolve().parents[1]/"data"
BAG = Path.home()/".cache/nederland-civ-cbs/woonplaats-board"


def features(layer):
    params = dict(service="WFS",version="2.0.0",request="GetFeature",typeNames="landschapsatlas:"+layer,
                  srsName="EPSG:28992",outputFormat="application/json",count=10000)
    with urlopen("https://services.rce.geovoorziening.nl/landschapsatlas/wfs?"+urlencode(params),timeout=60) as response:
        data=json.load(response)
    if len(data["features"])!=int(data["numberMatched"]):
        raise ValueError("Incomplete RCE layer "+layer)
    return data["features"]


def main():
    seats={(n,m):f"{x},{y}" for n,m,x,y,_ in json.loads((DATA/"towns.json").read_text())}
    pages=list(BAG.glob("*.json"))
    if not pages:
        raise ValueError("Build the city board first to cache the BAG boundaries")
    keys,areas=[],[]
    for page in pages:
        for record in json.loads(page.read_text())["features"]:
            p=record["properties"]
            if p["status"]=="Woonplaats aangewezen":
                keys.append(seats[p["woonplaats"].strip(),p["bronhouder_naam"].strip()])
                areas.append(make_valid(shape(record["geometry"])))
    tree=STRtree(areas)
    mills={}
    for feature in features("Molens"):
        p=feature["properties"]
        here=tree.query(shape(feature["geometry"]),predicate="intersects")
        if len(here):
            mills.setdefault(keys[min(here)],[]).append([p["NAAM"] or "Unnamed mill",p["FUNCTIE"],p["BOUWJAAR"],p["STAAT"],p["INFOLINK"]])
    for records in mills.values():
        records.sort(key=lambda r:(r[3]=="restant",r[0]))
    polders=features("droogmakerijen")
    polygons=[make_valid(shape(f["geometry"])) for f in polders]
    tree=STRtree(polygons)
    cells={}
    for col,first,ids in json.loads((DATA/"district-grid.json").read_text()):
        for i,land in enumerate(ids):
            if land in "09":
                continue
            row=first+i
            intersect=tree.query(Point(55000+math.sqrt(3)*1000*col,426000+2000*(row+col%2/2)),predicate="intersects")
            if len(intersect):
                cells[f"{col},{row}"]=int(min(intersect,key=lambda k:polygons[k].area))
    periods={"1550 en eerder":"1550 or earlier","1918 - heden":"1918 onward"}
    polders_data=[]
    for f in polders:
        p=f["properties"]
        # Boundary years also encode broad periods in this inventory.
        year=p["datum_droo"]
        date=str(year) if year and year not in (1549,1830,1918) else periods.get(p["periode"],p["periode"])
        polders_data.append([p["poldernaam"],date])
    for filename,content in [("city-mills",mills),("reclaimed-land",dict(polders=polders_data,cells=cells))]:
        (DATA/"topo"/(filename+".json")).write_text(json.dumps(content,ensure_ascii=False,separators=(",",":")))


if __name__=="__main__":
    main()
