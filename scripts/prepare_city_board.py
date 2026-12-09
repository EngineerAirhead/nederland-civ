"""Build city outlines, district stops and settlement density for the 2 km board."""
import json
import math
import sqlite3
from collections import defaultdict
from pathlib import Path
from urllib.parse import urlencode

from shapely import STRtree, make_valid, union_all
from shapely.geometry import Point, Polygon, shape

from prepare_national_cbs import BAG_AREAS, OUT, RD, fetch_json, gpkg_shape, polygon_parts, settlement_index, write_json

cache = Path.home() / ".cache/nederland-civ-cbs"
output = OUT / "city-board"
towns = json.loads((OUT / "towns.json").read_text())
seats = {(n, m): (x, y) for n, m, x, y, _ in towns}
provinces = []
for _, _, rings, *_ in json.loads((OUT / "provinces.json").read_text()):
    area = Polygon()
    for ring in rings:
        area = area.symmetric_difference(Polygon(ring))
    provinces.append(area)
country = union_all(provinces)
cells, centres, indices, classes = [], [], [], []
radius = 2000 / math.sqrt(3)
for col, first, ids in json.loads((OUT / "district-grid.json").read_text()):
    for i, cls in enumerate(ids):
        if cls == "9":
            continue
        row = first + i
        x, y = 55000 + 1.5 * radius * col, 426000 + 2000 * (row + col % 2 / 2)
        centre = Point(x, y)
        centres.append(centre)
        indices.append([col, row])
        classes.append(int(cls))
        cells.append(Polygon([(x + radius * math.cos(k * math.pi / 3), y + radius * math.sin(k * math.pi / 3)) for k in range(6)]))
in_country = [country.covers(p) for p in centres]
tree = STRtree(centres)
pages = cache / "woonplaats-board"
pages.mkdir(exist_ok=True)
chunks = defaultdict(dict)
# Choose one cartographic building within the BAG boundary and near the settlement seat.
types = {"vuurtoren": "lighthouse", "kasteel": "castle", "watertoren": "water tower",
         "stadion": "stadium", "stationsgebouw": "station", "kerk": "church"}
with sqlite3.connect(Path.home() / ".cache/nederland-civ-topography/top250.gpkg") as db:
    buildings = [(gpkg_shape(blob), kind) for blob, kind in db.execute(
        "SELECT geom,type_gebouw FROM top250nl_gebouw_punt ORDER BY rowid") if kind in types]
building_tree = STRtree([point for point, _ in buildings])
landmarks = {}
count = 0
url = BAG_AREAS + "?" + urlencode(dict(f="json", limit=100, crs=RD))
page = 0
while url:
    file = pages / f"{page}.json"
    if not file.exists():
        write_json(file, fetch_json(url))
    data = json.loads(file.read_text())
    for item in data["features"]:
        props = item["properties"]
        if props["status"] != "Woonplaats aangewezen":
            continue
        name, municipality = props["woonplaats"].strip(), props["bronhouder_naam"].strip()
        x, y = seats[name, municipality]
        boundary = make_valid(shape(item["geometry"]))
        seat = Point(x, y)
        nearby = []
        for i in building_tree.query(seat, predicate="dwithin", distance=1200):
            point, kind = buildings[i]
            if boundary.covers(point):
                nearby.append((seat.distance(point), kind))
        if nearby and name not in {"Delft", "Rotterdam"}:
            # Favour a distinctive structure among candidates in the same 300 m distance band.
            _, kind = min(nearby, key=lambda a: (int(a[0] / 300), list(types).index(a[1]), a[0]))
            landmarks[f"{x},{y}"] = types[kind]
        rings = [[[round(a), round(b)] for a, b, *_ in ring.coords]
                 for poly in polygon_parts(boundary.simplify(40))
                 for ring in [poly.exterior, *poly.interiors]]
        members = tree.query(boundary, predicate="covers")
        by_class = defaultdict(list)
        for idx in members:
            if in_country[idx]:
                by_class[classes[idx]].append(idx)
        stops = []
        for cls, options in sorted(by_class.items(), key=lambda c: -len(c[1])):
            nearest = min(options, key=lambda idx: centres[idx].distance(Point(x, y)))
            stops.append([cls, len(options), *indices[nearest]])
        chunk = f"{x//20000}-{(y-300000)//20000}"
        chunks[chunk][f"{x},{y}"] = [rings, stops]
        count += 1
    url = next((link["href"] for link in data["links"] if link["rel"] == "next"), None)
    page += 1
assert count == sum(map(len, chunks.values())) == len(towns)
write_json(output / "landmarks.json", landmarks)
for chunk, records in chunks.items():
    write_json(output / f"{chunk}.json", records)

# TOP10NL named built-up areas measure the fraction of a tile occupied by a settlement core.
cores, core_tree = settlement_index(cache)
density = {}
for cell, (col, row), cls in zip(cells, indices, classes):
    if cls != 3:
        continue
    parts = [cores[i].geometry.intersection(cell) for i in core_tree.query(cell, predicate="intersects")]
    cover = union_all(parts).area / cell.area if parts else 0
    density[f"{col},{row}"] = round(100 * min(1, cover))
write_json(output / "density.json", density)
print(count, "settlement boundaries;", len(density), "urban tiles")
