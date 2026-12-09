# Neighbourhood statistics

`buurten.geojson` contains the CBS Wijk- en Buurtkaart 2024 neighbourhoods intersecting the atlas extent. Coordinates use Amersfoort / RD New (EPSG:28992), in metres. The geometry is clipped to the map frame, simplified at 3 metres and snapped to a 1-metre grid for display. Statistics describe the whole original neighbourhood, including areas beyond the frame. The polygons are unsuitable for cadastral or legal use.

| Property | Meaning |
| --- | --- |
| `code`, `name`, `municipality` | CBS neighbourhood code, Dutch neighbourhood name and municipality name for the 2024 boundaries. |
| `population` | Residents on 1 January 2024, as published by CBS. |
| `density` | Residents per square kilometre of **land** on 1 January 2024. CBS calculates this from unrounded values and publishes neighbourhood density for places with at least ten residents. |
| `homes` | Dwellings on 1 January 2024. |
| `gp` | Mean distance residents travel by road to the nearest GP practice, in kilometres, for the 2024 reference year. |

Negative source suppression or missing-value codes are stored as JSON `null`. Zeroes remain zeroes. Water neighbourhoods can have missing indicators.

Source: Centraal Bureau voor de Statistiek, [Wijk- en Buurtkaart 2024](https://www.cbs.nl/nl-nl/dossier/nederland-regionaal/geografische-data/wijk-en-buurtkaart-2024), served by [PDOK WFS](https://service.pdok.nl/cbs/wijken-en-buurten-2024/wfs/v1_0?service=WFS&request=GetCapabilities). The service lists [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) as its access terms. See the [CBS 2024 definitions](https://www.cbs.nl/-/media/_pdf/2026/42/toelichting-variabelen-kwb-2024.pdf) for measurement and disclosure rules.

To refresh from the live service, install Shapely 2.x in a Python environment, then run `python3 scripts/prepare_cbs.py` from the project directory. Later source revisions can change the output.
