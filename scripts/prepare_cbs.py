"""Build the atlas neighbourhood extract. Requires Python 3 and shapely>=2."""

import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import urlopen

from shapely import box, make_valid, set_precision
from shapely.geometry import MultiPolygon, mapping, shape

ENDPOINT = 'https://service.pdok.nl/cbs/wijken-en-buurten-2024/wfs/v1_0'
from extent import BOUNDS
OUTPUT = Path(__file__).resolve().parents[1] / 'data/buurten.geojson'
FIELDS = {
    'name': 'buurtnaam', 'municipality': 'gemeentenaam', 'code': 'buurtcode',
    'population': 'aantalInwoners', 'density': 'bevolkingsdichtheidInwonersPerKm2',
    'homes': 'woningvoorraad', 'gp': 'huisartsenpraktijkGemiddeldeAfstandInKm',
}


def polygons(geometry):
    if geometry.is_empty:
        return
    if geometry.geom_type == 'Polygon':
        yield geometry
    elif hasattr(geometry, 'geoms'):
        for part in geometry.geoms:
            yield from polygons(part)


def main():
    params = dict(service='WFS', version='2.0.0', request='GetFeature',
                  typeNames='wijkenbuurten:buurten', outputFormat='application/json',
                  srsName='EPSG:28992', bbox=','.join(map(str, BOUNDS)) + ',EPSG:28992',
                  count=200, sortBy='buurtcode', propertyName=','.join([*FIELDS.values(), 'geom']))
    boundary = box(*BOUNDS)
    features = []
    seen = set()
    while True:
        params['startIndex'] = len(seen)
        with urlopen(ENDPOINT + '?' + urlencode(params), timeout=90) as response:
            page = json.load(response)['features']
        for item in page:
            source = item['properties']
            code = source['buurtcode']
            if code in seen:
                raise ValueError(f'Unexpected repeated neighbourhood {code}')
            seen.add(code)
            geom = make_valid(shape(item['geometry'])).intersection(boundary)
            parts = list(polygons(set_precision(geom.simplify(3), 1)))
            if not parts:
                continue
            geom = parts[0] if len(parts) == 1 else MultiPolygon(parts)
            values = {key: source.get(field) for key, field in FIELDS.items()}
            for key, value in values.items():
                if isinstance(value, (int, float)) and value < 0:
                    values[key] = None
            features.append(dict(type='Feature', properties=values, geometry=mapping(geom)))
        if len(page) < params['count']:
            break
    data = dict(type='FeatureCollection', name='CBS buurten 2024',
                crs={'type': 'name', 'properties': {'name': 'urn:ogc:def:crs:EPSG::28992'}},
                bbox=BOUNDS, features=features)
    OUTPUT.parent.mkdir(exist_ok=True)
    OUTPUT.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'{len(features)} neighbourhoods, {OUTPUT.stat().st_size:,} bytes')


if __name__ == '__main__':
    main()
