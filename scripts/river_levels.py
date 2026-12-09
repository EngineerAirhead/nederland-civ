"""Publish measured river stages in cm NAP. Run every ten minutes on the LAN host."""
import concurrent.futures
import json
import math
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.request import Request, urlopen

GAUGES=json.loads((Path(__file__).resolve().parents[1]/"data/topo/river-gauges.json").read_text())
URL="https://ddapi20-waterwebservices.rijkswaterstaat.nl/ONLINEWAARNEMINGENSERVICES/OphalenWaarnemingen"


def read_gauge(code,now):
    metadata={key:{"Code":v} for key,v in (("Compartiment","OW"),("Eenheid","cm"),("Grootheid","WATHTE"),("Hoedanigheid","NAP"))}
    start=now-timedelta(hours=25)
    query={"Locatie":{"Code":code},"AquoPlusWaarnemingMetadata":{"AquoMetadata":metadata},
           "Periode":{"Begindatumtijd":start.isoformat(timespec="seconds"),"Einddatumtijd":now.isoformat(timespec="seconds")}}
    request=Request(URL,data=json.dumps(query).encode(),headers={"Content-Type":"application/json"})
    with urlopen(request,timeout=25) as response:
        payload=json.load(response)
    samples={}
    for series in payload.get("WaarnemingenLijst",[]):
        aq=series["AquoMetadata"]
        if series["Locatie"]["Code"]!=code or aq.get("ProcesType")!="meting" or any(aq.get(k,{}).get("Code")!=v["Code"] for k,v in metadata.items()):
            continue
        name=series["Locatie"]["Naam"]
        for item in series["MetingenLijst"]:
            value=item["Meetwaarde"].get("Waarde_Numeriek")
            stamp=int(datetime.fromisoformat(item["Tijdstip"]).timestamp())
            if (item["WaarnemingMetadata"]["Kwaliteitswaardecode"]=="00" and isinstance(value,(int,float))
                    and math.isfinite(value) and abs(value)<10000 and start.timestamp()<=stamp<=now.timestamp()):
                samples[stamp]=value
    if not samples:
        raise ValueError("No valid measured water level")
    return {"code":code,"name":name,"samples":sorted(samples.items())}


def main(path):
    now=datetime.now(timezone.utc)
    previous=json.loads(path.read_text()) if path.exists() else {}
    output={}
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        queries={pool.submit(read_gauge,site["code"],now):city for city,site in GAUGES.items()}
        for future,city in queries.items():
            try:
                output[city]=future.result()
            except Exception as error:
                print(city,error,file=sys.stderr)
                site=GAUGES[city]
                cached=previous.get(city,{})
                output[city]=cached if cached.get("code")==site["code"] else {**site,"samples":[]}
    temp=path.with_suffix(".tmp")
    temp.write_text(json.dumps(output,ensure_ascii=False,separators=(",",":")))
    temp.replace(path)


if __name__=="__main__":
    main(Path(sys.argv[1]))
