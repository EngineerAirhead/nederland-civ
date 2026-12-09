"""Build compact columns of 2 km district IDs from the inspector's survey counts."""
import json
import math
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / "data"
coastal = json.loads((DATA / "land-use.json").read_text())["counts"]
columns = {}
for path in sorted((DATA / "use").glob("*-*.json")):
    for key, counts in json.loads(path.read_text()).items():
        col, row = map(int, key.split(","))
        x = 55000 + col * math.sqrt(3) * 1000
        y = 426000 + (row + col % 2 / 2) * 2000
        if 55000 <= x < 98000 and 426000 <= y < 464000:
            counts = coastal.get(key)
        if not counts or not sum(counts):
            continue
        category = counts.index(max(counts))
        for special in (1, 2):
            if counts[special] >= sum(counts) * .2:
                category = special
                break
        if category != 9:
            columns.setdefault(col, {})[row] = category

packed = [[col, min(rows), "".join(str(rows.get(i, 9)) for i in range(min(rows), max(rows)+1))]
          for col, rows in sorted(columns.items())]
(DATA / "district-grid.json").write_text(json.dumps(packed, separators=(",", ":")))
