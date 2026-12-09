# Terrain

The unlabelled basemap is a recoloured crop of the Dutch Kadaster's Basisregistratie Topografie (BRT), TOP10NL. Its geography comes from the terrein, waterdeel, gebouw, spoorbaandeel and wegdeel layers of the [PDOK TOP10NL map service](https://service.pdok.nl/kadaster/brt-top10nl/wms/v1_0?SERVICE=WMS&REQUEST=GetCapabilities). The atlas uses custom colours and omits place labels. Water beyond the mapped offshore extent continues in the sea colour.

© Kadaster, BRT TOP10NL, distributed through PDOK under [Creative Commons Attribution 4.0](https://creativecommons.org/licenses/by/4.0/). [Dataset and licence](https://api.pdok.nl/kadaster/brt-top10nl/ogc/v1?f=html). Map retrieved 7 December 2026.

The raster has 4,300 × 3,800 pixels. Coordinates are RD New (EPSG:28992), with the upper left corner at (55,000 m, 464,000 m) and the lower right at (98,000 m, 426,000 m). North is up and each pixel spans 10 m. No labels or hexes are baked into the raster.

Run `python3 scripts/build_terrain.py` from the project with Pillow and requests installed to refresh the snapshot. The upstream dataset can change between runs.

## Building coverage

The land-use inspector also reports the percentage of each tile covered by mapped [TOP10NL building polygons](https://api.pdok.nl/kadaster/brt-top10nl/ogc/v1/collections/gebouw_vlak?f=html). This uses the Kadaster CC BY 4.0 dataset retrieved on 7 December 2026. Building use can overlap any land-use class. Each footprint is clipped to the hex and map frame in RD New, then overlaps are dissolved before dividing by the clipped tile area.

Run `python3 scripts/prepare_buildings.py` with Shapely 2 installed to rebuild `data/buildings.json`.
