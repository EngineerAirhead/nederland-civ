"""Rebuild World Heritage footprints and their BAG settlement and hex indexes."""
import json
import math
import sys
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen
from shapely import make_valid, STRtree
from shapely.geometry import Polygon, shape
from prepare_heritage import DATA, BAG


def fetch():
    params = dict(service="WFS", version="2.0.0", request="GetFeature",
                  typeNames="ps-ch:rce_inspire_polygons", outputFormat="json", srsName="EPSG:28992",
                  filter='<Filter xmlns="http://www.opengis.net/fes/2.0"><PropertyIsLike wildCard="*" singleChar="?" escapeChar="!"><ValueReference>namespace</ValueReference><Literal>*werelderfgoed*</Literal></PropertyIsLike></Filter>')
    with urlopen("https://service.pdok.nl/rce/ps-ch/wfs/v1_0?"+urlencode(params), timeout=90) as response:
        return json.load(response)


def build(data):
    sites, ids, geometries = {}, [], []
    assert len(data['features']) == int(data['numberMatched']) > 0
    for f in data['features']:
        p = f['properties']
        url = p['ciCitation']
        key = url.rstrip('/').split('/')[-1]
        geom = make_valid(shape(f['geometry']))
        display = geom.simplify(12, preserve_topology=True)
        polygons = display.geoms if display.geom_type == 'MultiPolygon' else [display]
        rings = [[[round(x),round(y)] for x,y,*_ in ring.coords] for poly in polygons
                 for ring in [poly.exterior,*poly.interiors]]
        assert key not in sites
        pos = geom.representative_point()
        sites[key] = dict(name=p['text'],url=url,point=[round(pos.x),round(pos.y)],rings=rings)
        ids.append(key)
        geometries.append(geom)
    tree = STRtree(geometries)

    def associate(index,key,area):
        matches = [ids[i] for i in tree.query(area,predicate='intersects') if geometries[i].intersection(area).area > 0]
        if matches:
            index[key] = sorted(matches)

    cities, cells = {}, {}
    seats = {(n,m):f'{x},{y}' for n,m,x,y,_ in json.loads((DATA/'towns.json').read_text())}
    for page in BAG.glob('*.json'):
        for f in json.loads(page.read_text())['features']:
            p = f['properties']
            if p['status'] == 'Woonplaats aangewezen':
                associate(cities,seats[p['woonplaats'].strip(),p['bronhouder_naam'].strip()],make_valid(shape(f['geometry'])))
    assert cities
    radius = 2000/math.sqrt(3)
    for col,first,land in json.loads((DATA/'district-grid.json').read_text()):
        for i in range(len(land)):
            x,y = 55000+1.5*radius*col,426000+2000*(first+i+col%2/2)
            cell = Polygon([(x+radius*math.cos(j*math.pi/3),y+radius*math.sin(j*math.pi/3)) for j in range(6)])
            associate(cells,f'{col},{first+i}',cell)
    (DATA/'topo/wonders.json').write_text(json.dumps(dict(sites=sites,cities=cities,cells=cells),ensure_ascii=False,separators=(',',':')))


if __name__ == '__main__':
    build(json.loads(Path(sys.argv[1]).read_text()) if len(sys.argv)>1 else fetch())
