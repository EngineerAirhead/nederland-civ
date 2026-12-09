# Land use in the South Holland coastal atlas

The coloured map and hex percentages are derived from the same 20 m classified grid, sampled in projected metres (Amersfoort / RD New, EPSG:28992). The base survey is **Centraal Bureau voor de Statistiek, CBS Publicatiebestand NBBG2022 v1 definitief**. The map groups the original survey codes as follows. [CBS dataset](https://geodata.cbs.nl/files/Bodemgebruik/NBBG2022/) · [CBS classification and definitions](https://www.cbs.nl/-/media/cbs/onze-diensten/methoden/classificaties/overig/productbeschrijving-bestand-bodemgebruik-2022.pdf)

| Atlas class | Source classification |
| --- | --- |
| Water | 70–78 inland water and 80–83 sea and tidal water |
| Port industry | CBS business sites (24) inside a Provincie Zuid-Holland 2025 seaport-site polygon |
| Greenhouses | 50, glastuinbouw, land used for greenhouse horticulture |
| Urban land | 20–23, residential, retail/hospitality, public and socio-cultural sites |
| Business sites | Remaining class 24 industrial and business sites |
| Transport | 10–13, rail, major roads, airport, metro and light rail |
| Farmland | 51–53, other agriculture, crops and agricultural grassland |
| Nature & recreation | 40–44 recreational land and urban green space, 60–62 woodland and open natural land |
| Other developed land | 30, 32–36, waste, cemeteries, extraction, construction, other semi-paved sites, solar parks |
| Unclassified | Outside CBS coverage or code 90 (outside the surveyed administrative area); included in the denominator |

The port overlay uses the province's **Bedrijventerreinen** inventory, reference year 2025, where `werklocatie_type = A` records a *zeehaventerrein*. Only areas that CBS classified as industrial or business land become port industry. Harbour water, roads and other land use retain the CBS classification. The overlay measures land use in designated seaport business sites. Individual terminal operators and cargo types are outside the scope of the source. [Provincie Zuid-Holland, dataset and public-domain designation](https://data.overheid.nl/dataset/32709-bedrijventerreinen) · [Province map service](https://geoservices.zuid-holland.nl/arcgis/rest/services/Economie/Economie_bedrijventerreinen/MapServer/0)

Each grid cell covers 400 m². Its centre determines its land-use category and nearest hex centre. Percentages use all cell centres in the visible part of that hex. At the frame edge only the visible area contributes. The raster approximates polygon edges; CBS also applies minimum mapping areas to the original survey, so narrow or small features can be generalised. Greenhouse and urban percentages refer to land use, which can include spaces between buildings. The TOP10NL building footprint indicator uses a separate survey.

To rebuild, install NumPy, Shapely 2, Pillow and requests and run `python3 scripts/prepare_land_use.py`. The first run downloads the official national CBS GeoPackage (about 944 MB compressed) and caches it outside the project. The province service is queried for the 2025 inventory. Data files are served locally with the rest of the atlas.
