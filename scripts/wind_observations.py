"""Publish measured wind from the Buienradar station feed in Dutch board coordinates."""
from datetime import datetime
import json
import math
from pathlib import Path
import sys
import tempfile
import time
from urllib.request import urlopen
from zoneinfo import ZoneInfo
from pyproj import Transformer

URL = "https://data.buienradar.nl/2.0/feed/json"
ZONE = ZoneInfo("Europe/Amsterdam")


def measurements(records, now):
    project = Transformer.from_crs(4326, 28992, always_xy=True)
    stations = []
    for record in records:
        try:
            speed = float(record["windspeed"])
            x, y = project.transform(float(record["lon"]), float(record["lat"]))
            moment = datetime.fromisoformat(record["timestamp"])
            # The feed uses local clock time. At the autumn clock change use the
            # most recent occurrence that could already have been observed.
            stamps = [moment.timestamp()] if moment.tzinfo else [
                moment.replace(tzinfo=ZONE, fold=fold).timestamp() for fold in (0, 1)]
            stamp = max(t for t in stamps if t <= now + 60)
            if not (0 <= x <= 285000 and 300000 <= y <= 625000 and math.isfinite(speed) and speed >= 0):
                continue
            direction = record.get("winddirectiondegrees")
            stations.append(dict(id=str(record["stationid"]), name=record["stationname"].removeprefix("Meetstation "),
                                 x=round(x), y=round(y), speed=speed, time=int(stamp),
                                 direction=direction if isinstance(direction,(float,int)) and 0 <= direction <= 360 else None))
        except (KeyError, ValueError, TypeError):
            continue
    if not stations:
        raise ValueError("No usable wind observations")
    return sorted(stations,key=lambda item:item["id"])


if __name__ == "__main__":
    with urlopen(URL,timeout=20) as response:
        stations = measurements(json.load(response)["actual"]["stationmeasurements"],time.time())
    target = Path(sys.argv[1])
    with tempfile.NamedTemporaryFile(mode="w",dir=target.parent,delete=False) as out:
        json.dump(stations,out,separators=(",",":"),allow_nan=False)
    tmp = Path(out.name)
    tmp.chmod(0o644)
    tmp.replace(target)
