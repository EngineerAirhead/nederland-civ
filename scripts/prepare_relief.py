"""Bake Dutch crop parcels and Mapzen terrain lighting into the 250 m RD New overview."""
import json
import math
import sqlite3
from pathlib import Path
from urllib.request import urlretrieve

import numpy as np
from PIL import Image, ImageDraw
from pyproj import Transformer
from shapely import from_wkb

DATA = Path(__file__).resolve().parents[1] / "data"
CACHE = Path.home() / ".cache/nederland-civ-topography/terrarium-8"
WEST, NORTH, RES = 0, 625000, 250


def field_tints(size):
    """Average mapped 2025 crop parcels into the overview, keeping gaps transparent."""
    source = CACHE.parent/"fields-2025.gpkg"
    if not source.exists():
        temporary = source.with_suffix(".download")
        urlretrieve("https://service.pdok.nl/rvo/gewaspercelen/atom/downloads/"
                    "brpgewaspercelen_definitief_2025.gpkg", temporary)
        temporary.replace(source)
    factor = 4
    image = Image.new("RGBA", (size[0]*factor,size[1]*factor))
    pen = ImageDraw.Draw(image)
    with sqlite3.connect(source) as db:
        for category,crop,blob in db.execute("SELECT category,gewas,geom FROM brp_gewas"):
            if category=="Grasland":
                colour = "#78a069"
            elif category=="Bouwland":
                crop = (crop or "").lower()
                if any(grain in crop for grain in ("tarwe","gerst","rogge","haver","spelt")):
                    colour = "#d9bd73"
                elif "mais" in crop:
                    colour = "#a9b15f"
                else:
                    colour = "#c0ad78"
            else:
                colour = "#a6ae7b"
            header = 8+(0,32,48,48,64)[(blob[3]>>1)&7]
            shape = from_wkb(blob[header:])
            for poly in shape.geoms if shape.geom_type=="MultiPolygon" else (shape,):
                for i,ring in enumerate([poly.exterior,*poly.interiors]):
                    coords = np.asarray(ring.coords)[:,:2]
                    pixels = (coords-[WEST,NORTH])*[factor/RES,-factor/RES]
                    pen.polygon(pixels.astype(np.int32).ravel().tolist(),fill=colour if i==0 else (0,0,0,0))
    return np.asarray(image.resize(size,Image.Resampling.BOX),dtype=np.float32)


def local_mean(values,radius):
    # A summed-area table keeps both slope scales in floating point.
    padded = np.pad(values,radius,mode="edge")
    sums = np.pad(padded,((1,0),(1,0))).cumsum(0,dtype=np.float64).cumsum(1)
    n = 2*radius+1
    return (sums[n:,n:]-sums[:-n,n:]-sums[n:,:-n]+sums[:-n,:-n])/(n*n)


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    row, col = np.indices((1300, 1140))
    lon, lat = Transformer.from_crs(28992, 4326, always_xy=True).transform(
        WEST+(col+.5)*RES, NORTH-(row+.5)*RES)
    u = ((lon+180)/360*65536).astype(int)
    v = ((1-np.arcsinh(np.tan(np.radians(lat)))/math.pi)*32768).astype(int)
    elevation = np.zeros(row.shape, dtype=np.float32)
    for tx in range(u.min()//256, u.max()//256+1):
        for ty in range(v.min()//256, v.max()//256+1):
            area = (u//256==tx) & (v//256==ty)
            if not area.any():
                continue
            path = CACHE/f"{tx}-{ty}.png"
            if not path.exists():
                urlretrieve(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/8/{tx}/{ty}.png",path)
            rgb = np.asarray(Image.open(path).convert("RGB"),dtype=np.float32)[v[area]%256,u[area]%256]
            elevation[area] = rgb[:,0]*256+rgb[:,1]+rgb[:,2]/256-32768
    # Smooth building-scale noise before illuminating the slopes from the northwest.
    dy, dx = np.gradient(local_mean(elevation,2))
    wide_y, wide_x = np.gradient(local_mean(elevation,9))
    light = np.clip((dx+dy)*.065 + (wide_x+wide_y)*.17,-.66,.66)
    stops = [-15,0,8,35,90,220,350]
    palette = np.array([[63,118,102],[86,128,100],[142,153,94],[169,147,84],
                        [150,119,76],[141,112,83],[176,154,106]])
    rgb = np.stack([np.interp(elevation,stops,channel) for channel in palette.T],axis=-1)
    size = (elevation.shape[1],elevation.shape[0])
    land = Image.new("L",size)
    farm = Image.new("L",size)
    farm_pen = ImageDraw.Draw(farm)
    pen = ImageDraw.Draw(land)
    radius = 2000/math.sqrt(3)
    for column,first,ids in json.loads((DATA/"district-grid.json").read_text()):
        for i,category in enumerate(ids):
            if category in "09":
                continue
            x = 55000+1.5*radius*column
            y = 426000+2000*(first+i+column%2/2)
            corners = [((x+radius*math.cos(j*math.pi/3)-WEST)/RES,
                          (NORTH-y-radius*math.sin(j*math.pi/3))/RES) for j in range(6)]
            pen.polygon(corners,fill=255)
            if category=="6":
                farm_pen.polygon(corners,fill=255)
    fields = field_tints(size)
    mix = .89*(fields[:,:,3]/255)*(np.asarray(farm)/255)
    rgb += (fields[:,:,:3]-rgb)*mix[:,:,None]
    rgb += light[:,:,None]*163
    image = Image.fromarray(np.uint8(np.clip(rgb,0,255)))
    image.putalpha(land)
    output = DATA/"topo/relief.webp"
    temporary = output.with_suffix(".tmp.webp")
    image.save(temporary,quality=88,method=6)
    temporary.replace(output)


if __name__=="__main__":
    main()
