"""Aggregate final RVO 2025 BRP polygons in RD New to the atlas's 2 km hexes.

Run with Python, NumPy and Shapely 2. Input is PDOK's
brpgewaspercelen_definitief_2025.gpkg. No parcel geometries are published.
"""
import json
import math
from pathlib import Path
import sqlite3
import sys
from collections import Counter, defaultdict

import numpy as np
import shapely
from shapely.geometry import Polygon

ROOT = Path(__file__).resolve().parents[1]
RADIUS = 2000 / math.sqrt(3)


def board():
    keys, cells = [], []
    for col in range(-33, 135):
        for row in range(-65, 102):
            x = 55000 + col * 1.5 * RADIUS
            y = 426000 + 2000 * (row + col % 2 / 2)
            cells.append(Polygon([(x + RADIUS * math.cos(j*math.pi/3),
                                   y + RADIUS * math.sin(j*math.pi/3)) for j in range(6)]))
            keys.append(f"{col},{row}")
    return keys, np.array(cells)


def aggregate(source):
    keys, cells = board()
    tree = shapely.STRtree(cells)
    areas = defaultdict(Counter)
    labels = {}
    count = 0
    with sqlite3.connect(source.as_uri()+"?mode=ro",uri=True) as db:
        assert db.execute("SELECT srs_id FROM gpkg_geometry_columns WHERE table_name='brp_gewas'").fetchone()==(28992,)
        assert db.execute("SELECT DISTINCT jaar FROM brp_gewas").fetchall()==[(2025,)]
        cursor = db.execute("SELECT geom,gewas,gewascode,category FROM brp_gewas")
        while records := cursor.fetchmany(2048):
            blobs, codes = [], []
            for blob, name, code, category in records:
                # The GeoPackage header has an optional bounding envelope before its WKB.
                envelope_size = (0,32,48,48,64)[(blob[3] >> 1) & 7]
                blobs.append(blob[8+envelope_size:])
                codes.append(code)
                labels[str(code)] = (name,category)
            shapes = shapely.from_wkb(blobs)
            invalid = ~shapely.is_valid(shapes)
            shapes[invalid] = shapely.make_valid(shapes[invalid])
            parcel, cell = tree.query(shapes, predicate="intersects")
            parts, tiles = shapes[parcel], cells[cell]
            whole = shapely.covers(tiles,parts)
            size = shapely.area(parts)
            size[~whole] = shapely.area(shapely.intersection(parts[~whole],tiles[~whole]))
            for i,j,square_metres in zip(parcel,cell,size):
                if square_metres>0:
                    areas[keys[j]][codes[i]] += square_metres
            count += len(records)
    return dict(parcels=count,labels=labels,areas=areas)


if __name__ == "__main__":
    from crop_groups import write_index
    source = Path(sys.argv[1]).resolve()
    # Optional intermediate file makes label updates independent of the geometry pass.
    cache = Path(sys.argv[2]) if len(sys.argv)>2 else None
    if cache and cache.exists():
        data = json.loads(cache.read_text())
    else:
        data = aggregate(source)
        if cache:
            cache.write_text(json.dumps(data,separators=(",",":")))
    write_index(data,ROOT/"data/topo/crops.json")
