"""Export the main Rhine and Meuse branches from Kadaster TOP250NL in RD New."""
import json
import sqlite3
from pathlib import Path
from shapely import from_wkb, union_all

names = {"Waal", "Lek", "IJssel", "Maas", "Nederrijn", "Boven-Rijn", "Bijlandsch Kanaal",
         "Pannerdenschkanaal", "Nieuwe Maas", "Oude Maas", "Het Scheur", "Nieuwe Waterweg",
         "Boven Merwede", "Beneden-Merwede", "Nieuwe Merwede", "Noord", "Dordtsche Kil",
         "Bergsche Maas", "Afgedamde Maas", "Amer", "Hollandsch Diep", "Spui", "Haringvliet", "Overijsselsche Vecht", "Zwarte Water",
         "Oude IJssel", "Dommel", "Roer", "Berkel", "Dinkel", "Linde"}
db = sqlite3.connect(Path.home()/".cache/nederland-civ-topography/top250.gpkg")
out = {}
for kind in ("vlak", "lijn"):
    shapes = []
    for name, blob in db.execute(f"SELECT nederlandse_naam,geom FROM top250nl_waterdeel_{kind}"):
        if name in names:
            offset = 8 + [0,32,48,48,64][(blob[3] >> 1) & 7]
            shapes.append(from_wkb(blob[offset:]))
    geom = union_all(shapes).simplify(12)
    def rounded(coords):
        return [[round(x),round(y)] for x,y,*_ in coords]
    if kind == "vlak":
        out["banks"] = [[rounded(p.exterior.coords), *[rounded(r.coords) for r in p.interiors]] for p in geom.geoms]
    else:
        out["lines"] = [rounded(line.coords) for line in geom.geoms]
(Path(__file__).resolve().parents[1]/"data/rivers.json").write_text(json.dumps(out,separators=(",",":")))
