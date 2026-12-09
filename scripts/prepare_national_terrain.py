"""Render unlabelled national and regional Kadaster TOP250NL maps. Requires Pillow, Shapely and pyproj."""
import json
import math
import sqlite3
from pathlib import Path
from urllib.request import urlretrieve

from PIL import Image, ImageDraw
from pyproj import Transformer
from shapely import box, from_wkb, transform
from shapely.geometry import shape

ROOT = Path(__file__).resolve().parents[1]
CACHE = Path.home() / ".cache/nederland-civ-topography"
TOPO = "https://service.pdok.nl/kadaster/brt-topnl/atom/downloads/top250nl_Compleet.gpkg"
CONTEXT = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/ace5fed0eaf3c6c03c951e75b439ba8fffbc218e/geojson/ne_10m_land.geojson"
FRAME = (0, 300000, 285000, 625000)
TILE = 20000
TILE_PIXELS = 500
SEA, LAKE, RIVER = "#8ab6be", "#9ac2c5", "#89afaf"
LAND, NEIGHBOUR = "#e7dfc3", "#dedfd5"


def cached(name, url):
    CACHE.mkdir(parents=True, exist_ok=True)
    target = CACHE / name
    if not target.exists():
        part = target.with_suffix(".part")
        urlretrieve(url, part)
        part.replace(target)
    return target


def source_rows(db, layer, field):
    sql = f"SELECT {field}, geom FROM top250nl_{layer}"
    for category, blob in db.execute(sql):
        envelope = (blob[3] >> 1) & 7
        offset = 8 + [0, 32, 48, 48, 64][envelope]
        yield category, from_wkb(blob[offset:])


def parts(geometry):
    if geometry.is_empty:
        return
    if geometry.geom_type in ("Polygon", "LineString"):
        yield geometry
    elif hasattr(geometry, "geoms"):
        for member in geometry.geoms:
            yield from parts(member)


class Map:
    def __init__(self, extent, resolution):
        self.west, _, east, self.north = extent
        self.res = resolution
        self.image = Image.new("RGB", (round((east-self.west)/resolution),
                                       round((self.north-extent[1])/resolution)), SEA)
        self.draw = ImageDraw.Draw(self.image)

    def coordinates(self, ring):
        return [((x-self.west)/self.res, (self.north-y)/self.res) for x, y, *_ in ring.coords]

    def polygon(self, geometry, colour):
        for poly in parts(geometry):
            if poly.geom_type != "Polygon":
                continue
            shell = self.coordinates(poly.exterior)
            if not poly.interiors:
                self.draw.polygon(shell, fill=colour)
                continue
            # Preserve the underlying map where a polygon has interior rings.
            xmin, ymin, xmax, ymax = poly.bounds
            left = max(0, math.floor((xmin-self.west)/self.res))
            right = min(self.image.width, math.ceil((xmax-self.west)/self.res)+1)
            top = max(0, math.floor((self.north-ymax)/self.res))
            bottom = min(self.image.height, math.ceil((self.north-ymin)/self.res)+1)
            if right <= left or bottom <= top:
                continue
            mask = Image.new("1", (right-left, bottom-top))
            pen = ImageDraw.Draw(mask)
            pen.polygon([(x-left, y-top) for x, y in shell], fill=1)
            for hole in poly.interiors:
                pen.polygon([(x-left, y-top) for x, y in self.coordinates(hole)], fill=0)
            self.image.paste(colour, (left, top, right, bottom), mask)

    def line(self, geometry, colour, width=1):
        for member in parts(geometry):
            if member.geom_type == "LineString":
                self.draw.line(self.coordinates(member), fill=colour, width=width)


def maps(db, context):
    west, south, east, north = FRAME
    cols, rows = math.ceil((east-west)/TILE), math.ceil((north-south)/TILE)
    overview = Map(FRAME, 250)
    regional = Map((west, south, west+cols*TILE, south+rows*TILE), TILE/TILE_PIXELS)
    maps = (overview, regional)
    forward = Transformer.from_crs(4326, 28992, always_xy=True)
    clip = box(2.5, 50.3, 8.0, 54.0)
    for feature in context["features"]:
        land = shape(feature["geometry"]).intersection(clip)
        if not land.is_empty:
            projected = transform(land, forward.transform, interleaved=False)
            for m in maps:
                m.polygon(projected, NEIGHBOUR)

    backgrounds = [m.image.copy() for m in maps]
    country = None
    for name, geom in source_rows(db, "registratief_gebied_vlak", "type_regigebied"):
        if name == "land":
            country = geom
            for m in maps:
                m.polygon(geom, LAND)
    for table, field, colours in [
        ("terrein_vlak", "type_landgebruik", {"bos":"#a8bd96", "zand":"#e7d5a1","overig":"#d4d7ac"}),
        ("plaats_vlak", "type_gebied", {"woonkern":"#c7ab95"}),
        ("functioneel_gebied_vlak", "functioneel_gebied", {"haven":"#bbac98","bedrijventerrein":"#beb2a3",
                                                          "vliegveld, luchthaven":"#c4bcb0"}),
        ("waterdeel_vlak", "type_water", {"zee":SEA, "droogvallend":"#c0c6a9","meer, plas":LAKE,"waterloop":LAKE})
    ]:
        for category, geom in source_rows(db, table, field):
            if category in colours:
                for m in maps:
                    m.polygon(geom, colours[category])

    for category, geom in source_rows(db, "waterdeel_lijn", "type_water"):
        regional.line(geom, RIVER)
    for category, geom in source_rows(db, "wegdeel_lijn", "type_weg"):
        if category == "autosnelweg":
            overview.line(geom, "#bba887")
            regional.line(geom, "#bc9c77", 2)
        elif category in ("hoofdweg", "regionale weg"):
            regional.line(geom, "#b9ae98")
        elif category == "lokale weg":
            regional.line(geom, "#d0c6af")
    for category, geom in source_rows(db, "spoorbaandeel_lijn", "type_infrastructuur"):
        regional.line(geom, "#aba795")
    if country is None:
        raise ValueError("Missing TOP250NL national boundary")
    # Map sheets can include features just across the border. Clip the survey
    # to its country so international neighbours have a consistent background.
    for m, background in zip(maps, backgrounds):
        boundary = Image.new("1", m.image.size)
        pen = ImageDraw.Draw(boundary)
        for poly in parts(country):
            pen.polygon(m.coordinates(poly.exterior), fill=1)
            for hole in poly.interiors:
                pen.polygon(m.coordinates(hole), fill=0)
        background.paste(m.image, mask=boundary)
        m.image = background
    return overview, regional, cols, rows


def main():
    directory = ROOT/"data/topo"
    directory.mkdir(exist_ok=True, parents=True)
    context = json.loads(cached("land.geojson", CONTEXT).read_text())
    with sqlite3.connect(cached("top250.gpkg", TOPO)) as db:
        overview, regional, cols, rows = maps(db, context)
    overview.image.save(directory/"overview.webp", quality=86, method=5)
    for row in range(rows):
        for col in range(cols):
            x = col*TILE_PIXELS
            y = (rows-1-row)*TILE_PIXELS
            tile = regional.image.crop((x,y,x+TILE_PIXELS,y+TILE_PIXELS))
            tile.save(directory/f"{col}-{row}.webp", quality=84, method=4)
    print(f"Rendered {cols*rows} regional tiles and a {overview.image.size} national overview.")


if __name__ == "__main__":
    main()
