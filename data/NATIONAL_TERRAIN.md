# National terrain

The national map covers the European Netherlands in RD New (EPSG:28992), from (0, 300000) to (285000, 625000). Its terrain comes from Kadaster's TOP250NL GeoPackage, a generalized national survey at 1:250,000. The source archive used here was released on 7 October 2026. Town footprints, woodland, sand, lakes, tidal flats, waterways, roads, railway lines, harbours, industrial sites and airports are recoloured for the atlas. Natural Earth land outlines provide unlabelled geographic context beyond the Dutch survey.

© Kadaster, Basisregistratie Topografie, TOP250NL. [Official archive](https://service.pdok.nl/kadaster/brt-topnl/atom/top250nl.xml) · [Dataset and CC BY 4.0 licence](https://data.overheid.nl/en/dataset/80145-brt-top250nl). Background land geometry: [Natural Earth 1:10m land](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-land/), [public domain](https://www.naturalearthdata.com/about/terms-of-use/).

The 1,140 × 1,300 overview is 250 metres per pixel. Each regional tile is 500 × 500 pixels at 40 metres per pixel. The southwest corner of tile `column-row.webp` is (20000 × column, 300000 + 20000 × row). North is up and each tile includes its full 20 km square, including tiles that extend past the frame. The regional layer adds smaller roads, narrow watercourses and railway lines. The original South Holland corridor uses finer TOP10NL terrain.

Run `python3 scripts/prepare_national_terrain.py` with Pillow, Shapely 2.1+ and pyproj installed. Original source files are cached under `~/.cache/nederland-civ-topography/`. Later source releases can change the map.

Source fingerprint (SHA-256) for the published TOP250NL GeoPackage: `ea5d774e43d394314dd060cb7210c18ae47297990a3fe51c6db907914efca685`. The Natural Earth source is pinned to commit `ace5fed0eaf3c6c03c951e75b439ba8fffbc218e`.

## Main roads

The optional overlay draws in-service TOP250NL motorways at country scale. At regional scale it loads 20 km tiles and also draws numbered main N-roads. Lines use the published road geometry clipped to the Dutch national boundary. The overview is generalized and includes a compressed copy for lightweight loading. Run `python3 scripts/prepare_roads.py` with the same dependencies as the terrain generator to rebuild `data/roads/`.
