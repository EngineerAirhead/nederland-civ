"""Generate national land-use overview, detailed tiles and whole-hex statistics."""
import argparse
import json
import math
import sqlite3
from pathlib import Path

import numpy as np
import requests
import shapely
from PIL import Image, ImageColor
from shapely.geometry import shape

from prepare_land_use import CATEGORIES, CODES, IDS, PORT_URL, gpkg_geometry, prepare_source

WEST, SOUTH, EAST, NORTH = 0, 300000, 285000, 625000
HEX_WEST, HEX_SOUTH = 55000, 426000
RESOLUTION = 50
TILE = 20000
TILE_PIXELS = TILE // RESOLUTION
OUT = Path(__file__).resolve().parents[1] / "data/use"
XS = np.arange(WEST + RESOLUTION / 2, EAST, RESOLUTION)
YS = np.arange(NORTH - RESOLUTION / 2, SOUTH, -RESOLUTION)


def paint(grid, geom, value, only=None):
    if geom.is_empty:
        return
    xmin, ymin, xmax, ymax = geom.bounds
    cols = slice(XS.searchsorted(xmin), XS.searchsorted(xmax, side="right"))
    rows = slice((-YS).searchsorted(-ymax), (-YS).searchsorted(-ymin, side="right"))
    if cols.start == cols.stop or rows.start == rows.stop:
        return
    shapely.prepare(geom)
    for begin in range(rows.start, rows.stop, 250):
        part = slice(begin, min(begin + 250, rows.stop))
        target = grid[part, cols]
        inside = shapely.intersects_xy(geom, XS[None, cols], YS[part, None])
        if only is not None:
            inside &= target == only
        target[inside] = value


def province_ports(cache):
    source = cache / "pzh-seaports-all-2025.json"
    if not source.exists():
        url = PORT_URL
        q = dict(where="werklocatie_type='A' AND jaar='2025'", outSR=28992,
                 outFields="werklocatie_type,jaar", geometryPrecision=2, f="geojson")
        response = requests.get(url, params=q, timeout=120)
        response.raise_for_status()
        data = response.json()
        if not data.get("features") or data.get("exceededTransferLimit"):
            raise ValueError("Incomplete provincial IBIS inventory")
        source.write_text(json.dumps(data, separators=(",", ":")))
    return json.loads(source.read_text())["features"]


def classify(cache):
    grid = np.full((len(YS), len(XS)), IDS["unknown"], dtype=np.uint8)
    gpkg = prepare_source(cache)
    table = "CBS_Publicatiebestand_NBBG2022_v1_def_dissolved"
    with sqlite3.connect(f"file:{gpkg}?mode=ro", uri=True) as db:
        for code, blob in db.execute(f"SELECT NBBG22, Shape FROM {table} WHERE NBBG22 != 90 ORDER BY OBJECTID"):
            geom = gpkg_geometry(blob)
            for part in shapely.get_parts(geom):
                paint(grid, part, CODES[code])
    for feature in province_ports(cache):
        paint(grid, shape(feature["geometry"]), IDS["port"], only=IDS["business"])
    return grid


def image(array):
    img = Image.frombytes("P", (array.shape[1], array.shape[0]), array.tobytes())
    palette = [n for _, _, col, _ in CATEGORIES for n in ImageColor.getrgb(col)]
    img.putpalette(palette)
    return img


def tile_hexes(xs, ys):
    # Return two-dimensional keys for each pixel's nearest hex centre.
    # Keys pack signed indices in a fixed range larger than the national extent.
    spacing = math.sqrt(3) * 1000
    approx = np.rint((xs - HEX_WEST) / spacing).astype(int)[None, :]
    distance = np.full((len(ys), len(xs)), np.inf)
    keys = np.zeros(distance.shape, dtype=np.int32)
    for col in (approx - 1, approx, approx + 1):
        offset = (col % 2) / 2
        row = np.floor((ys[:, None] - HEX_SOUTH) / 2000 - offset + .5).astype(int)
        squared = (xs - (HEX_WEST + spacing * col))**2 + (ys[:, None]-(HEX_SOUTH + 2000*(row+offset)))**2
        better = squared < distance
        np.copyto(keys, ((col+100)*256 + row+100).astype(np.int32), where=better)
        np.minimum(distance, squared, out=distance)
    return keys


def write_tiles(grid):
    classes = [dict(id=id_, label=label, color=color) for id_, label, color, _ in CATEGORIES]
    classes[IDS["port"]]["label"] = "Port industry (Zuid-Holland)"
    all_counts = {}
    tile_keys = {}
    for j in range(math.ceil((NORTH - SOUTH) / TILE)):
        bottom = len(YS)-j*TILE_PIXELS
        top = max(0, bottom - TILE_PIXELS)
        for i in range(math.ceil((EAST - WEST) / TILE)):
            left, right = i*TILE_PIXELS, min(len(XS), (i+1)*TILE_PIXELS)
            area = grid[top:bottom,left:right]
            name = f"{i}-{j}"
            keys = tile_hexes(XS[left:right],YS[top:bottom])
            unique, inverse = np.unique(keys, return_inverse=True)
            freq = np.bincount(inverse.ravel()*len(classes)+area.ravel(),
                               minlength=len(unique)*len(classes)).reshape(-1,len(classes))
            for key, counts in zip(unique, freq):
                col, row = divmod(int(key),256)
                index = f"{col-100},{row-100}"
                all_counts.setdefault(index, np.zeros(len(classes),dtype=np.int64))
                all_counts[index] += counts
            tile_keys[name] = []
            padded = np.full((TILE_PIXELS,TILE_PIXELS), IDS["unknown"], dtype=np.uint8)
            padded[-area.shape[0]:,:area.shape[1]] = area
            image(padded).save(OUT/f"{name}.png", optimize=True)
    total = sum(v.sum() for v in all_counts.values())
    if total != grid.size:
        raise ValueError(f"Hex assignment lost cells: {total} != {grid.size}")
    # Carry every whole-hex total into each tile that can intersect its bounds.
    # This includes slivers which contain no 50 m sample centre in one tile.
    radius = 2000 / math.sqrt(3)
    for index in all_counts:
        col,row = map(int,index.split(","))
        x = HEX_WEST + col*radius*1.5
        y = HEX_SOUTH + 2000*(row + col%2/2)
        for i in range(math.floor((x-radius-WEST)/TILE),math.floor((x+radius-WEST)/TILE)+1):
            for j in range(math.floor((y-1000-SOUTH)/TILE),math.floor((y+1000-SOUTH)/TILE)+1):
                name = f"{i}-{j}"
                if name in tile_keys:
                    tile_keys[name].append(index)
    for tile, keys in tile_keys.items():
        rows = {k:all_counts[k].tolist() for k in keys}
        (OUT/f"{tile}.json").write_text(json.dumps(rows, separators=(",",":"))+"\n")

    # An overview pixel takes the most frequent of its 25 detailed cells.
    coarse = grid.reshape(len(YS)//5,5,len(XS)//5,5)
    scores = np.stack([(coarse == i).sum(axis=(1,3), dtype=np.uint8) for i in range(len(classes))])
    image(scores.argmax(axis=0).astype(np.uint8)).save(OUT/"overview.png", optimize=True)
    manifest = dict(resolution=RESOLUTION, overviewResolution=RESOLUTION*5, classes=classes,
                    tiles=list(tile_keys), bounds=[WEST,SOUTH,EAST,NORTH],tileSize=TILE)
    (OUT/"manifest.json").write_text(json.dumps(manifest,separators=(",",":"))+"\n")
    print(f"{len(tile_keys)} tiles, {len(all_counts)} whole hexes, {grid.size:,} cells",flush=True)


if __name__ == "__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cache",type=Path,default=Path.home()/".cache/nederland-civ-landuse")
    args=parser.parse_args()
    OUT.mkdir(parents=True,exist_ok=True)
    write_tiles(classify(args.cache))
