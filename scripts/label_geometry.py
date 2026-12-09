"""Fit cartographic lettering inside a land polygon."""
import math
import numpy as np
import shapely


def fit_label(land, name, anchors, viewport_size):
    """Find a large interior text rectangle, preferring central, level placements."""
    if land.is_empty or land.area < 1e6:
        return None
    if anchors.is_empty or anchors.area < 1e6:
        return None
    west,south,east,north = anchors.bounds
    centre = anchors.centroid
    aspect = max(3, len(name)*.78)
    # Include the interior point for islands that fall between grid samples.
    xs,ys = np.meshgrid(np.linspace(west,east,17), np.linspace(south,north,17))
    interior = anchors.representative_point()
    x,y = np.append(xs,interior.x),np.append(ys,interior.y)
    inside = shapely.contains_xy(anchors,x,y)
    x,y = x[inside],y[inside]
    shapely.prepare(land)
    west,south,east,north = land.bounds
    extent = math.hypot(east-west,north-south)
    centrality = np.hypot(x-centre.x,y-centre.y)/extent
    best_score,best = 0,None
    for degrees in [0,-20,20,-40,40,-60,60,-80]:
        angle = math.radians(degrees)
        corners = np.array([[-aspect,-1],[aspect,-1],[aspect,1],[-aspect,1]])/2
        corners = corners @ np.array([[math.cos(angle),-math.sin(angle)],[math.sin(angle),math.cos(angle)]])
        origins = np.column_stack((x,y))[:,None,:]
        lo = np.zeros(len(x))
        w,h = viewport_size
        hi = np.full(len(x),min(extent/aspect,w/np.ptp(corners[:,0]),h/np.ptp(corners[:,1])))
        for _ in range(10):
            mid = (lo+hi)/2
            rects = shapely.polygons(origins+mid[:,None,None]*corners)
            fits = shapely.covers(land,rects)
            lo,hi = np.where(fits,mid,lo),np.where(fits,hi,mid)
        scores = lo*(1-.5*centrality)*(1-.001*abs(degrees))
        i = np.argmax(scores)
        if scores[i]>best_score:
            best_score = scores[i]
            best = [round(x[i]),round(y[i]),degrees,int(lo[i]*aspect*.92),int(lo[i]*.92)]
    return best
