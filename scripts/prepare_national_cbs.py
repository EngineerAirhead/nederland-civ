"""Generate RD New municipality overview, neighbourhood tiles and gazetteer. Shapely 2.x."""
import argparse
import json
import math
import re
import unicodedata
import shutil
import sqlite3
import zipfile
from collections import defaultdict, namedtuple
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

from shapely import STRtree, box, from_wkb, make_valid, set_precision
from shapely.geometry import Point, mapping, shape

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data"
CBS_ZIP = "https://geodata.cbs.nl/files/Wijkenbuurtkaart/WijkBuurtkaart_2024_v3.zip"
BAG_AREAS = "https://api.pdok.nl/kadaster/bag/ogc/v2/collections/woonplaats/items"
LOCATIONS = "https://api.pdok.nl/bzk/locatieserver/search/v3_1/free"
RD = "http://www.opengis.net/def/crs/EPSG/0/28992"
WEST, SOUTH, EAST, NORTH = 0, 300000, 285000, 625000
STEP = 20000


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


def fetch_json(url):
    with urlopen(url, timeout=120) as response:
        return json.load(response)


def load_gpkg(cache):
    cache.mkdir(parents=True, exist_ok=True)
    gpkg = cache / "WijkBuurtkaart_2024_v3/wijkenbuurten_2024_v3.gpkg"
    if not gpkg.is_file():
        archive = cache / "cbs.zip"
        if not archive.exists():
            temp = cache / "cbs.part"
            with urlopen(CBS_ZIP, timeout=120) as source, temp.open("wb") as target:
                shutil.copyfileobj(source, target)
            temp.replace(archive)
        gpkg.parent.mkdir(exist_ok=True)
        with zipfile.ZipFile(archive) as source, source.open(gpkg.relative_to(cache).as_posix()) as member:
            temp = gpkg.with_suffix(".part")
            with temp.open("wb") as target:
                shutil.copyfileobj(member, target)
            temp.replace(gpkg)
    return gpkg


def gpkg_shape(blob):
    envelope_size = (0, 32, 48, 48, 64)[(blob[3] >> 1) & 7]
    polygon = from_wkb(blob[8 + envelope_size:])
    return polygon if polygon.is_valid else make_valid(polygon)


def polygon_parts(geometry):
    if geometry.is_empty:
        return
    if geometry.geom_type == "Polygon":
        yield geometry
    elif hasattr(geometry, "geoms"):
        for member in geometry.geoms:
            yield from polygon_parts(member)


def feature(geom, props):
    parts = list(polygon_parts(geom))
    if not parts:
        return None
    def rings(polygon):
        return [[[round(x), round(y)] for x, y in ring.coords] for ring in [polygon.exterior, *polygon.interiors]]
    if len(parts) == 1:
        geometry = {"type": "Polygon", "coordinates": rings(parts[0])}
    else:
        geometry = {"type": "MultiPolygon", "coordinates": [rings(p) for p in parts]}
    return {"type": "Feature", "properties": props, "geometry": geometry}


def features(db, table):
    name, code = ("buurtnaam", "buurtcode") if table == "buurten" else ("gemeentenaam", "gemeentecode")
    water_filter = "water != 'B'" if table == "buurten" else "water = 'NEE'"
    sql = f"""SELECT geom, {name}, gemeentenaam, {code}, aantal_inwoners,
              bevolkingsdichtheid_inwoners_per_km2, woningvoorraad, huisartsenpraktijk_gemiddelde_afstand_in_km
              FROM {table} WHERE {water_filter} ORDER BY {code}"""
    clip = box(WEST, SOUTH, EAST, NORTH)
    for blob, *row in db.execute(sql):
        props = dict(zip(("name","municipality","code","population","density","homes","gp"), row))
        for key in ("population","density","homes","gp"):
            if props[key] is not None and props[key] < 0:
                props[key] = None
        tolerance = 100 if table == "gemeenten" else 4
        geom = set_precision(gpkg_shape(blob).simplify(tolerance), 1)
        if not clip.covers(geom):
            geom = geom.intersection(clip)
        if not geom.is_empty:
            yield geom, props


def generate_cbs(cache):
    with sqlite3.connect(f"file:{load_gpkg(cache)}?mode=ro", uri=True) as db:
        overview = [feature(geom, p) for geom, p in features(db, "gemeenten")]
        write_json(OUT / "cbs/municipalities.json", {"type":"FeatureCollection","features":overview})
        tiles = defaultdict(list)
        for geom, props in features(db, "buurten"):
            xmin, ymin, xmax, ymax = geom.bounds
            for col in range(max(0, math.floor((xmin-WEST)/STEP)), math.ceil((xmax-WEST)/STEP)):
                for row in range(max(0, math.floor((ymin-SOUTH)/STEP)), math.ceil((ymax-SOUTH)/STEP)):
                    left, bottom = WEST+col*STEP, SOUTH+row*STEP
                    clip = box(left, bottom, left+STEP, bottom+STEP)
                    piece = geom if clip.covers(geom) else geom.intersection(clip)
                    part = feature(piece, props)
                    if part:
                        tiles[f"{col}-{row}"].append(part)
    for key, items in tiles.items():
        write_json(OUT / f"cbs/{key}.json", {"type":"FeatureCollection","features":items})
    write_json(OUT / "cbs/index.json", sorted(tiles))
    print(f"{len(overview)} municipalities, {len(tiles)} neighbourhood tiles", flush=True)


Settlement = namedtuple("Settlement", "geometry names population")


def simple_name(name):
    plain = unicodedata.normalize("NFKD", name.casefold())
    return "".join(ch for ch in plain if ch.isalnum())


def settlement_index(cache):
    # Cache a generalised copy of the named settlement footprints for repeat builds.
    file = cache / "settlements-2026-12.json"
    if not file.exists():
        cache.mkdir(parents=True, exist_ok=True)
        url = ("https://api.pdok.nl/kadaster/brt-top10nl/ogc/v1/collections/plaats_vlak/items?"
               + urlencode(dict(f="json", limit=1000, crs=RD)))
        items = []
        while url:
            page = fetch_json(url)
            for item in page["features"]:
                p = item["properties"]
                if p["typegebied"] not in {"woonkern", "deelkern", "gehucht", "buurtschap"}:
                    continue
                names = [simple_name(p[k]) for k in ("naamnl", "naamofficieel", "naamfries") if p.get(k)]
                geom = set_precision(shape(item["geometry"]).simplify(3), 1)
                if not geom.is_empty:
                    items.append([mapping(geom), names, p.get("aantalinwoners") or 0])
            url = next((link["href"] for link in page["links"] if link["rel"] == "next"), None)
        temp = file.with_suffix(".part")
        write_json(temp, items)
        temp.replace(file)
    items = [Settlement(shape(g), names, pop) for g, names, pop in json.loads(file.read_text())]
    return items, STRtree([item.geometry for item in items])


def populated_neighbourhoods(cache):
    # The unrounded official search centre often already lands in the built-up core.
    with sqlite3.connect(f"file:{load_gpkg(cache)}?mode=ro", uri=True) as db:
        rows = db.execute("""SELECT geom, buurtnaam, bevolkingsdichtheid_inwoners_per_km2, aantal_inwoners
                             FROM buurten WHERE water='NEE' AND aantal_inwoners>0""")
        areas = [(gpkg_shape(blob).simplify(4), simple_name(name), density, pop) for blob, name, density, pop in rows]
    return areas, STRtree([area[0] for area in areas])


def settlement_center(polygon, name, centre, items, index, neighbourhoods, buurt_index):
    # BAG areas can include sea and farmland. Keep reliable existing search seats.
    if centre is not None and polygon.covers(centre):
        hits = buurt_index.query(centre, predicate="intersects")
        if any(neighbourhoods[i][2] >= 500 for i in hits):
            return centre
    aliases = {simple_name(name), simple_name(re.sub(r"\s*\([^)]*\)\s*$", "", name))}
    central_names = {a + "centrum" for a in aliases} | {"centrum" + a for a in aliases}
    # A town-specific named centre also helps where TOP10NL records urban districts separately.
    for i in buurt_index.query(polygon, predicate="intersects"):
        geom, area_name, density, _ = neighbourhoods[i]
        if area_name in central_names and density > 0:
            overlap = geom.intersection(polygon)
            if overlap.area > geom.area / 2:
                return overlap.representative_point()
    best, highest = None, None
    for i in index.query(polygon, predicate="intersects"):
        place = items[i]
        overlap = polygon.intersection(place.geometry)
        if overlap.area < 1:
            continue
        fraction = overlap.area / place.geometry.area
        match = bool(aliases.intersection(place.names))
        if not match and fraction < .5:
            continue
        rank = (match, place.population * fraction, overlap.area)
        if best is None or rank > highest:
            best, highest = overlap, rank
    land = polygon if best is None else best
    if centre is not None and land.covers(centre):
        return centre
    main = max(polygon_parts(land), key=lambda geom: geom.area)
    if main.covers(main.centroid):
        return main.centroid
    return main.representative_point()


def generate_towns(cache):
    items, index = settlement_index(cache)
    neighbourhoods, buurt_index = populated_neighbourhoods(cache)
    # The Locatieserver supplies familiar town centres and the BAG registry supplies boundaries.
    params = dict(fq="type:woonplaats", rows=100, sort="identificatie asc",
                  fl="identificatie,woonplaatsnaam,gemeentenaam,centroide_rd", start=0)
    centres = {}
    while True:
        response = fetch_json(LOCATIONS + "?" + urlencode(params))["response"]
        for item in response["docs"]:
            coords = item["centroide_rd"].removeprefix("POINT(").removesuffix(")").split()
            centres[item["identificatie"]] = Point(*map(float, coords))
        params["start"] += len(response["docs"])
        if params["start"] >= response["numFound"]:
            break
        if not response["docs"]:
            raise ValueError("Incomplete town index")
    url = BAG_AREAS + "?" + urlencode(dict(f="json", limit=100, crs=RD))
    towns, ids = [], set()
    while url:
        page = fetch_json(url)
        for item in page["features"]:
            p = item["properties"]
            if p["status"] != "Woonplaats aangewezen":
                continue
            polygon = shape(item["geometry"])
            ident = p["identificatie"]
            if ident in ids:
                raise ValueError(f"Duplicate BAG identifier {ident}")
            ids.add(ident)
            centre = settlement_center(polygon, p["woonplaats"], centres.get(ident), items, index, neighbourhoods, buurt_index)
            x, y = round(centre.x), round(centre.y)
            if not (WEST <= x <= EAST and SOUTH <= y <= NORTH):
                raise ValueError(f"Town outside map frame: {p['woonplaats']}")
            # Estimate woonplaats residents from the fraction of each CBS buurt inside it.
            boundary = make_valid(polygon)
            population = 0
            for i in buurt_index.query(boundary, predicate="intersects"):
                geom, _, _, residents = neighbourhoods[i]
                population += residents * boundary.intersection(geom).area / geom.area
            towns.append([p["woonplaats"].strip(), p["bronhouder_naam"].strip(), x, y, round(population)])
        url = next((link["href"] for link in page["links"] if link["rel"] == "next"), None)
    if not ids.issuperset(centres):
        raise ValueError("BAG and Locatieserver have inconsistent active town sets")
    towns.sort(key=lambda town: (town[0].casefold(), town[1].casefold()))
    if len({(name, municipality) for name, municipality, *_ in towns}) != len(towns):
        raise ValueError("Town name and municipality do not uniquely identify all rows")
    write_json(OUT / "towns.json", towns)
    print(f"{len(towns)} BAG towns", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=Path.home()/".cache/nederland-civ-cbs")
    parser.add_argument("--only", choices=["cbs","towns"])
    args = parser.parse_args()
    if args.only != "towns":
        generate_cbs(args.cache)
    if args.only != "cbs":
        generate_towns(args.cache)
