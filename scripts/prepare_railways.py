"""Export in-use Dutch TOP250NL train lines in RD New metres."""
import json
import sqlite3

from shapely import line_merge
from shapely.geometry import MultiLineString

from prepare_national_terrain import ROOT, TOPO, cached, parts, source_rows


def main():
    with sqlite3.connect(cached("top250.gpkg", TOPO)) as db:
        country = next(g for kind, g in source_rows(db, "registratief_gebied_vlak", "type_regigebied") if kind == "land")
        lines = [line for active, geom in source_rows(db, "spoorbaandeel_lijn", "status='in gebruik' AND type_spoorbaan='trein'")
                 if active for line in parts(geom)]
    clipped = line_merge(MultiLineString(lines)).intersection(country)
    paths = []
    for line in parts(clipped):
        if line.geom_type == "LineString":
            coords = [[round(x), round(y)] for x, y, *_ in line.simplify(12).coords]
            if len(set(map(tuple, coords))) > 1:
                paths.append(coords)
    assert paths
    (ROOT / "data/topo/railways.json").write_text(json.dumps(paths, separators=(",", ":")))


if __name__ == "__main__":
    main()
