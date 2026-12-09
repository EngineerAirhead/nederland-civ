"""Generate board landscape symbols and province outlines from the local CBS and TOP250NL sources."""
import json
import math
import sqlite3
from urllib.parse import urlencode
from urllib.request import urlopen
from pathlib import Path

from label_geometry import fit_label
import numpy as np
from shapely import from_wkb, points, STRtree, union_all
from shapely.geometry import Point

DATA = Path(__file__).resolve().parents[1] / "data"
CACHE = Path.home() / ".cache"
# Cartographic label seats, in RD New, chosen on land within each province.
SEATS = {"Groningen": (245000,600000), "Friesland": (181000,564000),
         "Drenthe": (241000,545000), "Overijssel": (230000,493000),
         "Flevoland": (162000,491000), "Gelderland": (181000,458000),
         "Utrecht": (149000,458000), "Noord-Holland": (121000,522000),
         "Zuid-Holland": (90000,436000), "Zeeland": (52700,389500),
         "Noord-Brabant": (152000,395000), "Limburg": (194400,354800)}


def geometry(blob):
    size = (0,32,48,48,64)[(blob[3] >> 1) & 7]
    return from_wkb(blob[8+size:])


def write(name, data):
    (DATA/name).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))


def province_figures():
    # CBS regional key figures (70072NED), same reference year as the city panels.
    capitals = [("Groningen","Groningen"),("Friesland","Leeuwarden"),("Drenthe","Assen"),
                ("Overijssel","Zwolle"),("Flevoland","Lelystad"),("Gelderland","Arnhem"),
                ("Utrecht","Utrecht"),("Noord-Holland","Haarlem"),("Zuid-Holland","The Hague"),
                ("Zeeland","Middelburg"),("Noord-Brabant","'s-Hertogenbosch"),("Limburg","Maastricht")]
    query = urlencode({"$filter":"Perioden eq '2024JJ00' and startswith(RegioS,'PV')",
                       "$select":"RegioS,TotaleBevolking_1,Land_218,WaterTotaal_219","$format":"json"})
    cache = CACHE/"nederland-civ-cbs/province-figures-2024.json"
    if not cache.exists():
        with urlopen("https://opendata.cbs.nl/ODataApi/odata/70072ned/TypedDataSet?"+query,timeout=60) as response:
            records = json.load(response)["value"]
    else:
        records = json.loads(cache.read_text())
    figures = {}
    for row in records:
        name,capital = capitals[int(row["RegioS"].strip()[2:])-20]
        figures[name] = dict(capital=capital,population=row["TotaleBevolking_1"],
                             land=row["Land_218"],water=row["WaterTotaal_219"])
    assert len(figures)==12 and all(None not in v.values() for v in figures.values())
    cache.parent.mkdir(parents=True,exist_ok=True)
    cache.write_text(json.dumps(records))
    return figures


def provinces():
    features = []
    figures = province_figures()
    with sqlite3.connect(CACHE/"nederland-civ-topography/top250.gpkg") as db:
        for name, blob in db.execute("SELECT nederlandse_naam,geom FROM top250nl_registratief_gebied_vlak WHERE type_regigebied='provincie'"):
            geo = geometry(blob).simplify(200)
            seat = SEATS[name]
            assert geo.covers(Point(*seat)), name
            polygons = geo.geoms if geo.geom_type == "MultiPolygon" else [geo]
            rings = [[[round(x),round(y)] for x,y,*_ in ring.coords]
                     for p in polygons for ring in [p.exterior,*p.interiors]]
            layout = fit_label(geo,name,geo,(285000,325000))
            features.append([name,seat,rings,figures[name],layout])
    assert len(features)==12
    write("provinces.json", features)


def landscapes():
    cells = [(col,first+i) for col,first,ids in json.loads((DATA/"district-grid.json").read_text())
             for i,category in enumerate(ids) if category=="7"]
    # Fixed lattice of samples contained inside each flat-topped hex.
    radius = 2000/math.sqrt(3)
    offsets = [(x,y) for x in range(-1000,1001,200) for y in range(-900,901,200)
               if abs(x)+abs(y)/math.sqrt(3)<radius]
    x = np.array([55000+col*1.5*radius for col,row in cells])[:,None] + np.array([x for x,y in offsets])
    y = np.array([426000+(row+col%2/2)*2000 for col,row in cells])[:,None] + np.array([y for x,y in offsets])
    source = next((CACHE/"nederland-civ-landuse").glob("*.gpkg"))
    with sqlite3.connect(source) as db:
        sql = "SELECT NBBG22,Shape FROM CBS_Publicatiebestand_NBBG2022_v1_def_dissolved WHERE NBBG22 IN (60,61,83)"
        cover = {60:[],61:[],83:[]}
        for code,blob in db.execute(sql):
            cover[code].append(geometry(blob))
    samples = points(x.ravel(),y.ravel())
    def fraction(code):
        hits = STRtree(cover[code]).query(samples,predicate="within")[0]
        inside = np.zeros(len(samples),dtype=bool)
        inside[hits] = True
        return inside.reshape(x.shape).mean(axis=1)
    woods, dry = fraction(60), fraction(61)
    coast = union_all(cover[83]).simplify(75).buffer(4000)
    result = {}
    for i,(col,row) in enumerate(cells):
        if dry[i]>=.30 and dry[i]>woods[i] and coast.covers(Point(55000+col*1.5*radius,426000+(row+col%2/2)*2000)):
            result[f"{col},{row}"]="dunes"
        elif woods[i]>=.30:
            result[f"{col},{row}"]="woodland"
    add_regional_patterns(result)
    write("landscapes.json",result)


def add_regional_patterns(result):
    with sqlite3.connect(CACHE/"nederland-civ-topography/top250.gpkg") as db:
        provinces = {name:geometry(blob) for name,blob in db.execute(
            "SELECT nederlandse_naam,geom FROM top250nl_registratief_gebied_vlak "
            "WHERE type_regigebied='provincie' AND nederlandse_naam IN ('Flevoland','Zeeland')")}
        tidal = union_all([geometry(blob) for blob, in db.execute(
            "SELECT geom FROM top250nl_waterdeel_vlak WHERE type_water='zee' OR nederlandse_naam='Oosterschelde'")])
    estuaries = provinces["Zeeland"].intersection(tidal)
    for col,first,ids in json.loads((DATA/"district-grid.json").read_text()):
        for i,category in enumerate(ids):
            row = first+i
            centre = Point(55000+col*math.sqrt(3)*1000,426000+(row+col%2/2)*2000)
            if category=="6" and provinces["Flevoland"].covers(centre):
                result[f"{col},{row}"] = "polder"
            elif category=="0" and estuaries.covers(centre):
                result[f"{col},{row}"] = "tidal"


if __name__=="__main__":
    provinces()
    landscapes()
