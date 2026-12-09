"""Render North Sea context and the surveyed terrain under the fixed board."""
import math
import sqlite3
import json

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from shapely import box, transform, union_all, contains_xy
from shapely.geometry import shape
from pyproj import Transformer
from prepare_national_terrain import CACHE, CONTEXT, SEA, NEIGHBOUR, ROOT, TOPO, cached, parts, source_rows

# Half-kilometre pixels keep the regional coast visible around the survey frame.
EXTENT = (-625000, 0, 915000, 925000)
RES = 500
OUT = ROOT / "data/topo"


def main():
    west, south, east, north = EXTENT
    size = ((east-west)//RES, (north-south)//RES)
    land = Image.new("L", size)
    pen = ImageDraw.Draw(land)
    project = Transformer.from_crs(4326, 28992, always_xy=True)
    clip = box(-12, 44, 21, 60)
    for feature in json.loads(cached("land.geojson", CONTEXT).read_text())["features"]:
        geom = shape(feature["geometry"]).intersection(clip)
        if geom.is_empty:
            continue
        for poly in parts(transform(geom, project.transform, interleaved=False)):
            if poly.geom_type != "Polygon":
                continue
            for i,ring in enumerate([poly.exterior,*poly.interiors]):
                pen.polygon([((x-west)/RES,(north-y)/RES) for x,y,*_ in ring.coords],fill=0 if i else 255)

    # Decorative coastal tints follow the shore. They do not encode measured depth.
    sea = Image.new("RGB",size,"#284f68")
    for radius,colour in [(42,"#508ba0"),(15,"#75b6bb"),(4,"#9fcec6"),(1,"#dedbb0")]:
        # A soft-edged band at each distance reads as a coastal shelf at country scale.
        mask = land.filter(ImageFilter.GaussianBlur(radius)).point(
            lambda level: max(0,min(255,(level-32)*6)))
        sea.paste(colour,(0,0,*size),mask)
    # Sparse swell marks are drawn in water before the land mask is applied.
    swells = ImageDraw.Draw(sea,"RGBA")
    for row in range(0,size[1],19):
        for col in range(0,size[0],26):
            seed = (row*397 ^ col*503) % 29
            if seed>6:
                continue
            x,y = col+seed*2,row+seed
            swells.line([(x,y),(x+3,y-1),(x+7,y),(x+10,y)],fill=(194,220,218,48),width=1)
    # Muted paper grain at several scales keeps foreign land subordinate to the board.
    rng = np.random.default_rng(42)
    tone = np.zeros((size[1],size[0]),dtype=np.float32)
    for spacing, amplitude in [(80,12),(18,8),(4,4)]:
        grain = rng.integers(0,256,(size[1]//spacing+1,size[0]//spacing+1),dtype=np.uint8)
        layer = Image.fromarray(grain).resize(size,Image.Resampling.BICUBIC)
        tone += (np.asarray(layer,dtype=np.float32)/127.5-1)*amplitude
    context = Image.fromarray(np.uint8(np.clip(np.array([133,143,124])+tone[:,:,None],0,255)))
    rivers_url = CONTEXT.replace("ne_10m_land","ne_10m_rivers_lake_centerlines")
    pen = ImageDraw.Draw(context)
    for feature in json.loads(cached("context-rivers.geojson",rivers_url).read_text())["features"]:
        if int(feature["properties"].get("scalerank",10))>7:
            continue
        lines = shape(feature["geometry"]).intersection(clip)
        for line in parts(transform(lines,project.transform,interleaved=False)):
            if line.geom_type=="LineString" and not line.is_empty:
                pen.line([((x-west)/RES,(north-y)/RES) for x,y,*_ in line.coords], fill="#798e89")
    # Dissolving the provinces gives the outer frame its own fine border.
    with sqlite3.connect(cached("top250.gpkg",TOPO)) as db:
        country = union_all([geo for kind,geo in source_rows(db,"registratief_gebied_vlak","type_regigebied")
                             if kind=="provincie"])
    for polygon in parts(country.simplify(150)):
        edge = [((x-west)/RES,(north-y)/RES) for x,y,*_ in polygon.exterior.coords]
        pen.line(edge,fill="#687565",width=5)
        pen.line(edge,fill="#d7cc9d",width=2)
    sea.paste(context,(0,0,*size),land)
    sea.save(OUT/"board-context.webp",quality=88,method=6)

    # The high-resolution Dutch survey supplies the remaining detail inside its frame.
    survey = Image.open(OUT/"overview.webp").convert("RGB")
    pixels = np.asarray(survey).astype(np.int16)
    alpha = np.full(pixels.shape[:2],255,dtype=np.uint8)
    for colour in (SEA, NEIGHBOUR):
        rgb = tuple(bytes.fromhex(colour[1:]))
        diff = np.abs(pixels-rgb).max(axis=2)
        alpha = np.minimum(alpha,np.clip((diff-5)*20,0,255).astype(np.uint8))
    # Marine cells expose the continuous sea backdrop; inland water retains
    # its distinct tile colour. Use the same cell centres as the game board.
    with sqlite3.connect(cached("top250.gpkg",TOPO)) as db:
        marine = union_all([g for kind,g in source_rows(db,"waterdeel_vlak","type_water") if kind=="zee"])
    marine_columns = []
    for col,first,ids in json.loads((ROOT/"data/district-grid.json").read_text()):
        x=55000+col*math.sqrt(3)*1000
        mask="".join("1" if id=="0" and contains_xy(marine,x,426000+(first+i+col%2/2)*2000) else "0"
                     for i,id in enumerate(ids))
        if "1" in mask:
            start,end=mask.index("1"),mask.rindex("1")+1
            marine_columns.append([col,first+start,mask[start:end]])
    (ROOT/"data/marine-cells.json").write_text(json.dumps(marine_columns,separators=(",",":")))
    survey.putalpha(Image.fromarray(alpha))
    survey.save(OUT/"board-survey.webp",quality=90,method=6)


if __name__=="__main__":
    main()
