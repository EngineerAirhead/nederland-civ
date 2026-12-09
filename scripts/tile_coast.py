"""Preserve coastal terrain, land use and neighbourhood search at national zoom levels."""
import json
from pathlib import Path
from PIL import Image
from shapely.geometry import shape
from extent import BOUNDS

DATA = Path(__file__).resolve().parents[1] / "data"
OUT = DATA / "coast"
TILE = 20000
WEST, SOUTH, EAST, NORTH = BOUNDS
OUT.mkdir(exist_ok=True)
for source, prefix, step, suffix in [('terrain.webp','terrain',10,'webp'),('land-use.png','use',20,'png')]:
    with Image.open(DATA / source) as image:
        for i in range(WEST//TILE,(EAST-1)//TILE+1):
            for j in range((SOUTH-300000)//TILE,(NORTH-300001)//TILE+1):
                left=max(i*TILE,WEST); right=min((i+1)*TILE,EAST)
                low=max(300000+j*TILE,SOUTH); high=min(300000+(j+1)*TILE,NORTH)
                crop=image.crop(((left-WEST)//step,(NORTH-high)//step,(right-WEST)//step,(NORTH-low)//step))
                options={'lossless':True,'method':5} if suffix=='webp' else {'optimize':True}
                crop.save(OUT / f'{prefix}-{i}-{j}.{suffix}',**options)
entries=[]
for feature in json.loads((DATA / "buurten.geojson").read_text())["features"]:
    p=feature["properties"]
    point=shape(feature["geometry"]).representative_point()
    entries.append([f"{p['name']} · {p['municipality']} ({p['code']})",round(point.x,1),round(point.y,1)])
(OUT / "search.json").write_text(json.dumps(entries,ensure_ascii=False,separators=(',',':')))
