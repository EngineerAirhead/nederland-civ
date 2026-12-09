"""Measure TOP10NL building footprint coverage of each displayed hex. Requires Shapely 2."""
import json
import math
from pathlib import Path
from time import sleep
from urllib.parse import urlencode
from urllib.request import urlopen

from shapely import STRtree, box, make_valid, union_all
from shapely.geometry import Polygon, shape

SOURCE = "https://api.pdok.nl/kadaster/brt-top10nl/ogc/v1/collections/gebouw_vlak/items"
RD = "http://www.opengis.net/def/crs/EPSG/0/28992"
from extent import BOUNDS
OUTPUT = Path(__file__).resolve().parents[1] / "data/buildings.json"


def download():
    query = {"bbox": ",".join(map(str, BOUNDS)), "bbox-crs": RD, "crs": RD, "limit": 1000, "f": "json"}
    url = SOURCE + "?" + urlencode(query)
    while url:
        for attempt in range(4):
            try:
                with urlopen(url, timeout=90) as response:
                    page = json.load(response)
                break
            except OSError:
                if attempt == 3:
                    raise
                sleep(2 ** attempt)
        for feature in page["features"]:
            geom = shape(feature["geometry"])
            yield geom if geom.is_valid else make_valid(geom)
        url = next((link["href"] for link in page["links"] if link["rel"] == "next"), None)


def measure():
    buildings = list(download())
    if not buildings:
        raise ValueError("No building polygons returned")
    index = STRtree(buildings)
    frame = box(*BOUNDS)
    radius = 2000 / math.sqrt(3)
    shares = {}
    for col in range(math.ceil((BOUNDS[2]-BOUNDS[0])/(1.5*radius))+1):
        for row in range(-1, math.ceil((BOUNDS[3]-BOUNDS[1])/2000)+1):
            x = BOUNDS[0] + col * 1.5 * radius
            y = BOUNDS[1] + (row + (col % 2) / 2) * 2000
            corners = [(x + radius * math.cos(i * math.pi / 3),
                        y + radius * math.sin(i * math.pi / 3)) for i in range(6)]
            tile = Polygon(corners).intersection(frame)
            if tile.area < 1:
                continue
            candidates = index.query(tile, predicate="intersects")
            covered = union_all([buildings[i].intersection(tile) for i in candidates]).area
            shares[f"{col},{row}"] = round(100 * covered / tile.area, 3)
    OUTPUT.write_text(json.dumps(shares, separators=(",", ":")) + "\n")
    print(f"Measured {len(buildings)} mapped buildings across {len(shares)} hexes")


if __name__ == "__main__":
    measure()
