"""Publish fresh NS GPS fixes from NDOV as one atomic static JSON snapshot."""
import gzip
import json
import math
import sys
import time
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from pathlib import Path

import zmq
from pyproj import Transformer

TOPIC = b"/RIG/NStreinpositiesInterface5"
JOURNEY_TOPIC = b"/RIG/InfoPlusRITInterface5"
AMSTERDAM = ZoneInfo("Europe/Amsterdam")
project = Transformer.from_crs(4326, 28992, always_xy=True)


def timestamp(value):
    return int(datetime.fromisoformat(value).timestamp()) if value else None


def number_field(text):
    try:
        value = float(text)
        return value if math.isfinite(value) and value >= 0 else None
    except (ValueError, TypeError):
        return None


def ingest_journey(payload, journeys, now):
    root = ET.fromstring(gzip.decompress(payload))
    product = root.find(".//{*}ReisInformatieProductRitInfo")
    if product is None:
        return
    version = timestamp(product.get("TimeStamp"))
    expires = timestamp(product.findtext("{*}RIPAdministratie/{*}GeldigTot"))
    if not version or not expires or expires <= now:
        return
    for run in product.findall("{*}RitInfo"):
        number = run.findtext("{*}TreinNummer")
        day = run.findtext("{*}TreinDatum")
        if not number or not day:
            continue
        by_day = journeys.setdefault(number, {})
        if day in by_day and by_day[day]["version"] > version:
            continue
        stops = []
        first = None
        for station in run.findall(".//{*}LogischeRitDeelStation"):
            if station.findtext("{*}Stopt[@InfoStatus='Actueel']", station.findtext("{*}Stopt[@InfoStatus='Gepland']")) != "J":
                continue
            planned = timestamp(station.findtext("{*}AankomstTijd[@InfoStatus='Gepland']"))
            expected = timestamp(station.findtext("{*}AankomstTijd[@InfoStatus='Actueel']"))
            depart = timestamp(station.findtext("{*}VertrekTijd[@InfoStatus='Actueel']") or
                               station.findtext("{*}VertrekTijd[@InfoStatus='Gepland']"))
            times = [t for t in (depart, expected or planned) if t]
            if times:
                first = min(times + ([first] if first else []))
            if not (planned or expected):
                continue
            dest = station.findtext("{*}TreinEindBestemming[@InfoStatus='Actueel']/{*}LangeNaam")
            stops.append({"code": station.findtext("{*}Station/{*}StationCode"),
                          "name": station.findtext("{*}Station/{*}LangeNaam"),
                          "scheduled": planned, "expected": expected, "destination": dest})
        stops.sort(key=lambda s: s["expected"] or s["scheduled"])
        by_day[day] = dict(version=version, expires=expires, start=first, stops=stops, kind=run.findtext("{*}TreinSoort"))


def next_call(days, fix_time, now):
    local_day = datetime.fromtimestamp(fix_time, AMSTERDAM).date()
    candidates = []
    for day in (local_day, local_day - timedelta(days=1)):
        run = days.get(day.isoformat())
        if not run or not run["start"] or run["start"] > fix_time + 600 or now >= run["expires"]:
            continue
        stops = run["stops"]
        stop = next((s for s in stops if (s["expected"] or s["scheduled"]) >= now), None)
        if stop:
            candidates.append({"day": day.isoformat(), "kind": run["kind"],
                               "destination": stop["destination"] or stops[-1]["name"], "next": stop})
    return candidates[0] if len(candidates) == 1 else None


def ingest(payload, trains, now):
    root = ET.fromstring(gzip.decompress(payload))
    for train in root.findall(".//{*}TreinLocation"):
        number = train.findtext("{*}TreinNummer", "")
        if not number.isdigit():
            continue
        for unit in train.findall("{*}TreinMaterieelDelen"):
            try:
                stamp = int(datetime.fromisoformat(unit.findtext("{*}GpsDatumTijd")).timestamp())
                if not now - 120 < stamp <= now + 5 or (number in trains and trains[number][3] >= stamp):
                    continue
                x, y = project.transform(float(unit.findtext("{*}Longitude")), float(unit.findtext("{*}Latitude")))
                if not (0 <= x <= 285000 and 300000 <= y <= 625000):
                    continue
                angle = number_field(unit.findtext("{*}Richting"))
                speed = number_field(unit.findtext("{*}Snelheid"))
                trains[number] = [number, round(x), round(y), stamp, round(angle) % 360 if angle is not None else None,
                                 round(speed, 1) if speed is not None else None]
            except (TypeError, ValueError, OverflowError):
                continue


def main(output):
    output.parent.mkdir(parents=True, exist_ok=True)
    sock = zmq.Context.instance().socket(zmq.SUB)
    sock.subscribe(TOPIC)
    sock.subscribe(JOURNEY_TOPIC)
    sock.connect("tcp://pubsub.besteffort.ndovloket.nl:7664")
    trains = {}
    journeys = {}
    histories = {}
    next_write = 0
    while True:
        if sock.poll(1000):
            frames = sock.recv_multipart()
            try:
                payload = b"".join(frames[1:])
                if frames[0] == TOPIC:
                    ingest(payload, trains, time.time())
                elif frames[0] == JOURNEY_TOPIC:
                    ingest_journey(payload, journeys, time.time())
            except (ET.ParseError, OSError, EOFError, ValueError) as error:
                print(error, file=sys.stderr, flush=True)
        if time.monotonic() >= next_write:
            now = int(time.time())
            trains = {key: fix for key, fix in trains.items() if fix[3] > now - 120}
            journeys = {number: {d: r for d, r in days.items() if r["expires"] > now}
                        for number, days in journeys.items() if any(r["expires"] > now for r in days.values())}
            histories = {number: histories.get(number, []) for number in trains}
            records = []
            for number, fix in trains.items():
                points = histories[number]
                x, y, stamp = fix[1:4]
                if not points or stamp > points[-1][2]:
                    if points:
                        px, py, previous = points[-1]
                        gap = stamp - previous
                        if gap > 60 or math.hypot(x-px, y-py) > 200 + 100*gap:
                            points.clear()
                    points.append([x, y, stamp])
                points[:] = [p for p in points[-24:] if p[2] > now-120]
                records.append(fix + [next_call(journeys.get(number, {}), stamp, now), points])
            temporary = output.with_suffix(".tmp")
            temporary.write_text(json.dumps({"asOf": now, "trains": records}, separators=(",", ":")))
            temporary.replace(output)
            next_write = time.monotonic() + 5


if __name__ == "__main__":
    main(Path(sys.argv[1]))
