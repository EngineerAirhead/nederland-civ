"""Build the 20 m classified land-use raster and hex counts in the atlas RD grid."""
import argparse
import json
import math
import shutil
import sqlite3
import zipfile
from pathlib import Path
from urllib.request import urlretrieve

import numpy as np
import requests
import shapely
from PIL import Image, ImageColor
from shapely.geometry import shape

ROOT = Path(__file__).resolve().parents[1]
CBS_URL = ("https://geodata.cbs.nl/files/Bodemgebruik/NBBG2022/"
           "CBS_Publicatiebestand_NBBG2022_v1_def_GPKG.zip")
PORT_URL = ("https://geoservices.zuid-holland.nl/arcgis/rest/services/Economie/"
            "Economie_bedrijventerreinen/MapServer/0/query")
from extent import WEST, SOUTH, EAST, NORTH
RES = 20
X = np.arange(WEST + RES / 2, EAST, RES)
Y = np.arange(NORTH - RES / 2, SOUTH, -RES)
# id, atlas label, ink, CBS NBBG2022 codes. Port sites refine class 24.
CATEGORIES = [
    ("water", "Water", "#76afc2", [*range(70, 79), *range(80, 84)]),
    ("port", "Port industry", "#b57538", []),
    ("glass", "Greenhouses", "#a7ce64", [50]),
    ("urban", "Urban land", "#d28d82", [20, 21, 22, 23]),
    ("business", "Business sites", "#a294ad", [24]),
    ("transport", "Transport", "#676b75", [10, 11, 12, 13]),
    ("farmland", "Farmland", "#ddcb8a", [51, 52, 53]),
    ("green", "Nature & recreation", "#72a183", [40, 41, 42, 43, 44, 60, 61, 62]),
    ("other", "Other developed land", "#bbafa2", [30, 32, 33, 34, 35, 36]),
    ("unknown", "Unclassified", "#d9dce1", [90]),
]
IDS = {row[0]: i for i, row in enumerate(CATEGORIES)}
CODES = {code: i for i, (_, _, _, codes) in enumerate(CATEGORIES) for code in codes}


def gpkg_geometry(blob):
    # GeoPackageBinary embeds WKB after its header and optional coordinate envelope.
    envelope_type = (blob[3] >> 1) & 7
    return shapely.from_wkb(blob[8 + [0, 32, 48, 48, 64][envelope_type]:])


def paint(grid, geom, value, only=None):
    if geom.is_empty:
        return
    xmin, ymin, xmax, ymax = geom.bounds
    cols = slice(X.searchsorted(xmin), X.searchsorted(xmax, side="right"))
    rows = slice((-Y).searchsorted(-ymax), (-Y).searchsorted(-ymin, side="right"))
    target = grid[rows, cols]
    if not target.size:
        return
    shapely.prepare(geom)
    inside = shapely.intersects_xy(geom, X[None, cols], Y[rows, None])
    if only is not None:
        inside &= target == only
    target[inside] = value


def prepare_source(cache):
    cache.mkdir(parents=True, exist_ok=True)
    gpkg = cache / "CBS_Publicatiebestand_NBBG2022_v1_def.gpkg"
    if not gpkg.exists():
        archive = cache / "nbbg.zip"
        if not archive.exists():
            temp = archive.with_suffix(".part")
            urlretrieve(CBS_URL, temp)
            temp.replace(archive)
        with zipfile.ZipFile(archive) as source:
            names = [name for name in source.namelist() if name.endswith(".gpkg")]
            if len(names) != 1:
                raise ValueError(f"Expected one CBS GeoPackage: {names}")
            temp = gpkg.with_suffix(".part")
            with source.open(names[0]) as src, temp.open("wb") as dst:
                shutil.copyfileobj(src, dst, 1024 * 1024)
            temp.replace(gpkg)
    return gpkg


def load_ports(cache):
    path = cache / f"pzh-port-2025-{WEST}-{SOUTH}-{EAST}-{NORTH}.json"
    if not path.exists():
        query = dict(where="werklocatie_type='A' AND jaar='2025'",
                     geometry=f"{WEST},{SOUTH},{EAST},{NORTH}",
                     geometryType="esriGeometryEnvelope", inSR=28992, outSR=28992,
                     spatialRel="esriSpatialRelIntersects", outFields="werklocatie_type,jaar",
                     geometryPrecision=2, f="geojson")
        res = requests.get(PORT_URL, params=query, timeout=100)
        res.raise_for_status()
        d = res.json()
        if not d.get("features") or d.get("exceededTransferLimit"):
            raise ValueError(f"Incomplete 2025 port-site inventory from {PORT_URL}")
        path.write_text(json.dumps(d, separators=(",", ":")))
    return json.loads(path.read_text())["features"]


def hex_counts(grid):
    # Assign pixel centres to the nearest centre, using the same origin and
    # stagger as atlas.js. At most three candidate columns can be closest.
    spacing = math.sqrt(3) * 1000
    approx_col = np.rint((X - WEST) / spacing).astype(int)
    counts = {}
    for y, line in zip(Y, grid):
        dist = np.full(len(X), np.inf)
        keys = np.zeros(len(X), dtype=int)
        for col in (approx_col - 1, approx_col, approx_col + 1):
            offset = col % 2 / 2
            row = np.floor((y - SOUTH) / 2000 - offset + .5).astype(int)
            squared = (X - (WEST + col * spacing))**2 + (y - (SOUTH + (row + offset)*2000))**2
            update = squared < dist
            dist[update] = squared[update]
            keys[update] = ((col + 1)*32 + row + 2)[update]
        for key in np.unique(keys):
            col, row = divmod(int(key), 32)
            name = f"{col-1},{row-2}"
            if name not in counts:
                counts[name] = np.zeros(len(CATEGORIES), dtype=int)
            counts[name] += np.bincount(line[keys == key], minlength=len(CATEGORIES))
    assert sum(int(values.sum()) for values in counts.values()) == grid.size
    return {key: values.tolist() for key, values in counts.items()}


def build(cache):
    grid = np.full((len(Y), len(X)), IDS["unknown"], dtype=np.uint8)
    gpkg = prepare_source(cache)
    table = "CBS_Publicatiebestand_NBBG2022_v1_def_dissolved"
    query = f"""SELECT NBBG22, Shape FROM {table}
                JOIN rtree_{table}_Shape r ON OBJECTID = r.id
                WHERE r.maxx >= ? AND r.minx <= ? AND r.maxy >= ? AND r.miny <= ?
                ORDER BY OBJECTID"""
    with sqlite3.connect(f"file:{gpkg}?mode=ro", uri=True) as db:
        for code, blob in db.execute(query, (WEST, EAST, SOUTH, NORTH)):
            geom = gpkg_geometry(blob)
            geom = shapely.clip_by_rect(geom, WEST, SOUTH, EAST, NORTH)
            for part in shapely.get_parts(geom):
                paint(grid, part, CODES[code])
    for feature in load_ports(cache):
        paint(grid, shape(feature["geometry"]), IDS["port"], only=IDS["business"])

    counts = hex_counts(grid)
    data = ROOT / "data"
    image = Image.frombytes("P", (len(X), len(Y)), grid.tobytes())
    palette = [n for _, _, col, _ in CATEGORIES for n in ImageColor.getrgb(col)]
    image.putpalette(palette)
    image.save(data / "land-use.png", optimize=True)
    metadata = dict(resolution=RES,
                    classes=[dict(id=id_, label=label, color=color) for id_, label, color, _ in CATEGORIES],
                    counts=counts)
    (data / "land-use.json").write_text(json.dumps(metadata, separators=(",", ":")) + "\n")
    print(f"Classified {grid.size:,} cells across {len(counts)} hexes.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache", type=Path, default=Path.home() / ".cache/nederland-civ-landuse")
    build(parser.parse_args().cache)
