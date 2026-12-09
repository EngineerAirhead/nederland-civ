"""Export land boundaries and interior label anchors for the atlas surroundings."""
import json
from label_geometry import fit_label
from shapely import box, transform
from shapely.affinity import rotate, translate
from shapely.geometry import shape
from pyproj import Transformer
from prepare_board_backdrop import EXTENT, OUT
from prepare_national_terrain import CONTEXT, cached, parts

projection = Transformer.from_crs(4326,28992,always_xy=True)
frame = box(*EXTENT)
# Layouts use the minimum-zoom viewport at each width/height ratio.
ASPECTS = [.30,.36,.40,.45,.50,.56,.64,.75,285/325,1,1.15,1.33,1.5,1.6,1.78,2,2.4,3,4]


def local_features(layer):
    url = CONTEXT.replace("ne_10m_land","ne_10m_"+layer)
    for feature in json.loads(cached(layer+".geojson",url).read_text())["features"]:
        geo = shape(feature["geometry"]).intersection(box(-12,43,22,61))
        if not geo.is_empty:
            yield feature["properties"],transform(geo,projection.transform,interleaved=False).intersection(frame)


def main():
    borders = []
    for _,geo in local_features("admin_0_boundary_lines_land"):
        for line in parts(geo.simplify(120)):
            if line.geom_type=="LineString":
                borders.append([[round(x),round(y)] for x,y,*_ in line.coords])
    labels = []
    for properties,geo in local_features("admin_0_countries"):
        name = properties["NAME_EN"]
        if name=="Netherlands" or geo.buffer(-3500).is_empty:
            continue
        # Avoid tiny enclaves and keep the letter outlines off the border stroke.
        land = geo.simplify(300).buffer(-600)
        layouts = []
        for ratio in ASPECTS:
            w,h = max(285000,325000*ratio),max(325000,285000/ratio)
            # Camera centres range from (0,300000) to (285000,625000).
            reachable = land.intersection(box(-w/2,300000-h/2,285000+w/2,625000+h/2))
            overview = box(142500-w*.48,462500-h*.47,142500+w*.48,462500+h*.44)
            visible = reachable.intersection(overview)
            # Keep names discoverable at Fit country whenever there is visible land.
            anchors = visible if visible.area>=1e6 else reachable
            layout = fit_label(reachable,name,anchors,(w,h))
            if layout and name=="Germany" and ratio<=285/325:
                # Leave room between the lettering and Dutch border-city banners on phones.
                x,y,angle,width,height = layout
                lettering = rotate(box(x-width/2,y-height/2,x+width/2,y+height/2),-angle,origin=(x,y))
                for east in range(40000,0,-1000):
                    if reachable.covers(translate(lettering,xoff=east)):
                        layout[0] += east
                        break
            layouts.append(layout)
        if any(layouts):
            labels.append([name,layouts])
    data = {"borders":borders,"aspects":ASPECTS,"labels":labels}
    (OUT/"country-context.json").write_text(json.dumps(data,separators=(",",":")))



if __name__=="__main__":
    main()
