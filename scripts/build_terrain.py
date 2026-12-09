"""Render a north-up RD New TOP10NL crop. Requires Pillow and requests."""
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from pathlib import Path
from time import sleep

import requests
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SERVICE = "https://service.pdok.nl/kadaster/brt-top10nl/wms/v1_0"
LAYERS = "terrein,waterdeel,gebouw,spoorbaandeel,wegdeel"
from extent import WEST, SOUTH, EAST, NORTH
RESOLUTION = 10
WIDTH, HEIGHT = (EAST-WEST)//RESOLUTION, (NORTH-SOUTH)//RESOLUTION
TILE = 900

# Match the published WMS symbology before substituting the atlas inks.
# The WMS has already rasterised the individual roads, structures and parcels.
COLORS = {
    "#ffffff": "#ded5b4", "#cccccc": "#c8bfaa", "#888888": "#b2aa95",
    "#4e4e4e": "#9c9180", "#000000": "#8f8576", "#ffffde": "#e4d7b1",
    "#ffff73": "#d4c997", "#c9eb70": "#b3c393", "#8ca800": "#879e78",
    "#bee8ff": "#8ebbbd", "#a0dcff": "#82b2ba", "#00c5ff": "#78a8b3",
    "#ccB366": "#c8c0a3", "#ff0000": "#b18d77", "#e60000": "#a8816d",
    "#ffff00": "#e8d6a5", "#ffaa00": "#d3b792",
}
def rgb(hex_color):
    return bytes.fromhex(hex_color[1:])

def tile(job):
    x, y = job
    width, height = min(TILE, WIDTH-x), min(TILE, HEIGHT-y)
    left, top = WEST + x * RESOLUTION, NORTH - y * RESOLUTION
    bbox = left, top-height * RESOLUTION, left+width * RESOLUTION, top
    params = dict(service="WMS", version="1.3.0", request="GetMap", layers=LAYERS,
                  styles="", crs="EPSG:28992", bbox=",".join(map(str, bbox)),
                  width=width, height=height, format="image/png", transparent="TRUE")
    for attempt in range(4):
        try:
            res = requests.get(SERVICE, params=params, timeout=100)
            res.raise_for_status()
            image = Image.open(BytesIO(res.content)).convert("RGBA")
            if image.size != (width, height):
                raise ValueError(f"Unexpected WMS tile size {image.size}")
            break
        except (OSError, requests.RequestException):
            if attempt == 3:
                raise
            sleep(2 ** attempt)
    # Sea beyond TOP10NL's mapped extent inherits the sea colour.
    sheet = Image.new("RGB", image.size, "#a0dcff")
    sheet.paste(image, mask=image.getchannel("A"))
    return job, sheet

def main():
    canvas = Image.new("RGB", (WIDTH, HEIGHT))
    jobs = [(x, y) for y in range(0, HEIGHT, TILE) for x in range(0, WIDTH, TILE)]
    with ThreadPoolExecutor(max_workers=4) as pool:
        for location, sheet in pool.map(tile, jobs):
            canvas.paste(sheet, location)
    matching = Image.new("P", (1, 1))
    sources = b"".join(map(rgb, COLORS))
    matching.putpalette(sources + rgb("#ffffff") * (256-len(COLORS)))
    ink = canvas.quantize(palette=matching, dither=Image.Dither.NONE)
    ink.putpalette(b"".join(map(rgb, COLORS.values())) + rgb(COLORS["#ffffff"]) * (256-len(COLORS)))
    destination = ROOT / "data" / "terrain.webp"
    destination.parent.mkdir(exist_ok=True)
    ink.convert("RGB").save(destination, lossless=True, method=5)
    print(destination)

if __name__ == "__main__":
    main()
