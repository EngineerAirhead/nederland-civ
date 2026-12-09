"""Combine declared variants of the same crop before ranking areas."""
from collections import Counter
import json
import unicodedata

# Dutch labels not covered here retain their original registry name.
PREFIXES = [
    ("grasland", "Grassland", "grass"), ("grasklaver", "Grass–clover", "grass"),
    ("graszaad", "Grass seed", "grass"), ("graszoden", "Turf grass", "grass"),
    ("aardappel", "Potatoes", "potato"), ("mais", "Maize", "maize"),
    ("tarwe", "Wheat", "grain"), ("gerst", "Barley", "grain"),
    ("rogge", "Rye", "grain"), ("haver", "Oats", "grain"), ("triticale", "Triticale", "grain"),
    ("spelt", "Spelt", "grain"), ("bieten, suiker", "Sugar beet", "root"),
    ("bieten, voeder", "Fodder beet", "root"), ("uien", "Onions", "bulb"),
    ("tulp", "Tulips", "flower"), ("lelie", "Lilies", "flower"), ("hyacint", "Hyacinths", "flower"),
    ("appel", "Apples", "fruit"), ("peren", "Pears", "fruit"), ("peer", "Pears", "fruit"),
    ("wortel", "Carrots", "root"), ("peen", "Carrots", "root"), ("winterpeen", "Carrots", "root"),
    ("luzerne", "Alfalfa", "grass"), ("cichorei", "Chicory", "root"),
    ("vlas", "Flax", "flower"), ("koolzaad", "Rapeseed", "flower"),
    ("veldbonen", "Field beans", "rows"), ("broccoli", "Broccoli", "rows"),
    ("asperge", "Asparagus", "rows"), ("aardbei", "Strawberries", "fruit"),
    ("pompoen", "Pumpkins", "fruit"), ("kruidenrijk grasland", "Herb-rich grassland", "grass"),
    ("agrarisch natuurmengsel","Farmland habitat mix","grass"),
    ("engels raaigras","Perennial ryegrass","grass"), ("italiaans raaigras","Italian ryegrass","grass"),
    ("overige gras, groenbemesting","Cover grass","grass"), ("drachtplanten","Nectar plants","flower"),
    ("laanbomen/parkbomen","Avenue and park trees","fruit"), ("bos- en haagplanten","Woodland and hedging plants","rows"),
    ("sierheesters en klimplanten","Ornamental shrubs and climbers","rows"), ("sierconiferen","Ornamental conifers","rows"),
    ("granen, overig","Other cereals","grain"), ("klaver, rode","Red clover","flower"), ("klaver, witte","White clover","flower"),
    ("japanse haver","Japanese oats","grain"), ("bonen, veld","Field beans","rows"), ("erwten","Peas","rows"),
    ("rietland","Reeds","grass"), ("soedangras","Sudangrass and sorghum","grain"),
    ("stamsperziebonen","Bush beans","rows"), ("overige bloemen, bloembollen","Other flower bulbs","flower"),
    ("overige bloemen","Other flowers","flower"), ("vaste planten","Perennial plants","rows"),
    ("tagetes patula","French marigolds","flower"), ("overige groenbemesters, vlinder","Legume cover crops","rows"),
    ("pioenroos","Peonies","flower"), ("hennep","Hemp","rows"), ("waspeen","Carrots","root"),
    ("kerstbomen","Christmas trees","rows"), ("bloemkool","Cauliflower","rows"), ("kersen","Cherries","fruit"),
    ("witte kool","White cabbage","rows"), ("miscanthus","Miscanthus","grass"),
    ("overige niet genoemde groenten","Other vegetables","rows"), ("narcis","Daffodils","flower"),
    ("witlofwortel","Chicory roots","root"), ("bloemzaden","Flower seed","flower"), ("pruimen","Plums","fruit"),
    ("spruitkool","Brussels sprouts","rows"), ("knolselderij","Celeriac","root"),
    ("zonnebloem","Sunflowers","flower"), ("rietzwenkgras","Tall fescue","grass"),
]


def classify(name, category):
    text = unicodedata.normalize("NFKD",name).encode("ascii","ignore").decode().lower()
    if category not in ("Bouwland","Grasland","Blijvende teelt") or any(
        term in text for term in ("braak","landschapselement","onbeteeld","bufferstrook","ongecodeerd","bos zonder herplantplicht","bos met herplantplicht")
    ):
        return None
    for prefix,label,art in PREFIXES:
        if text.startswith(prefix):
            return label,art
    return name,"rows"


def write_index(data, target):
    classes = {str(code):classify(*item) for code,item in data["labels"].items()}
    crops = sorted(set(v for v in classes.values() if v))
    indexes = {crop:i for i,crop in enumerate(crops)}
    cells = {}
    for key,areas in data["areas"].items():
        totals = Counter()
        for code,area in areas.items():
            crop = classes[str(code)]
            if crop:
                totals[indexes[crop]] += area
        if max(totals.values(),default=0) < 1:
            continue
        top = sorted(totals.items(),key=lambda item:(-item[1],item[0]))[:2]
        cells[key] = [round(sum(totals.values())),*[v for i,area in top if area>=1 for v in (i,round(area))]]
    result = dict(year=2025,crops=crops,cells=cells)
    tmp = target.with_suffix(".tmp")
    tmp.write_text(json.dumps(result,ensure_ascii=False,separators=(",",":")))
    tmp.replace(target)
    print(f"{data['parcels']:,} parcels processed, {len(cells):,} crop hexes")
