"""Build the major-road overlay from the national Kadaster TOP250NL GeoPackage."""
import gzip
import json
import sqlite3
from collections import defaultdict
from pathlib import Path
from shapely import box, line_merge, set_precision, union_all
from shapely.geometry import MultiLineString
from prepare_national_terrain import cached, source_rows, parts, FRAME, TILE, TOPO

OUT = Path(__file__).resolve().parents[1] / "data/roads"


def encode(roads, extent, tolerance):
    paths = [[], []]
    for category, lines in enumerate(roads):
        for line in parts(lines.intersection(extent)):
            if line.geom_type != "LineString":
                continue
            points = [[round(x), round(y)] for x, y, *_ in line.simplify(tolerance).coords]
            if len(set(map(tuple, points))) > 1:
                paths[category].append(points)
    return paths


def save(name, value):
    (OUT / name).write_text(json.dumps(value, separators=(",", ":")))


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    by_route = defaultdict(list)
    with sqlite3.connect(cached("top250.gpkg", TOPO)) as db:
        boundary = next(g for name, g in source_rows(db,"registratief_gebied_vlak","type_regigebied") if name=="land")
        field = "json_array(type_weg,coalesce(awegnummer,nwegnummer,''),status)"
        for info, geom in source_rows(db, "wegdeel_lijn", field):
            kind, number, status = json.loads(info)
            if status == "in gebruik" and (kind == "autosnelweg" or kind == "hoofdweg" and number.startswith("N")):
                by_route[kind, number].extend(parts(geom))
    groups=[[], []]
    for (kind, _), segments in by_route.items():
        merged = line_merge(MultiLineString(segments)).intersection(boundary)
        groups[kind=="autosnelweg"].extend(g for g in parts(merged) if g.geom_type=="LineString")
    roads=[MultiLineString(group) for group in groups]
    # The overview only needs motorways. Quantize to 100 m for compact coordinates.
    motorways=line_merge(union_all(list(parts(set_precision(roads[1],250)))))
    overview=encode([MultiLineString([]),motorways],box(*FRAME),250)
    save("overview.json",[[[[round(x/100),round(y/100)] for x,y in line] for line in group] for group in overview])
    overview_file = OUT / "overview.json"
    (OUT / "overview.json.gz").write_bytes(gzip.compress(overview_file.read_bytes(), mtime=0))
    keys=[]
    for col in range(15):
        for row in range(17):
            left=col*TILE;bottom=300000+row*TILE
            frame=box(left,bottom,left+TILE,bottom+TILE)
            data=encode(roads,frame,18)
            if any(data):
                key=f"{col}-{row}";keys.append(key);save(key+".json",data)
    save("index.json",keys)

if __name__ == "__main__":
    main()
