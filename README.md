# Nederland Civ

[Explore the Dutch map](https://www.jeroencools.com/experiments/nederland-civ/)

Andrej Karpathy’s **usaciv** inspired this atlas. His map turns US public data into a strategy board where you can select a city and see what distinguishes its economy. Nederland Civ applies that idea to Dutch settlements, using CBS employment figures to compare each municipality’s specialisms with the national average. [Explore the original US map](https://karpathy.ai/usaciv/) · [Read Karpathy’s announcement](https://x.com/karpathy/status/2125779541952246039) · [Download the original US source (ZIP)](https://karpathy.ai/usaciv/usaciv-source.zip)

A static atlas of the European Netherlands, including the Wadden Islands. It opens as an illustrated strategy board. Click a province or its name while the borders are visible for its capital, residents, land area and water area (CBS regional key figures, 2024). The country view shows all 12 provinces, fading their lettering and borders at closer zoom. A fixed 2 km grid shows the same surveyed districts at every zoom. The overview paints field patterns, woodland clusters and dune ridges in the same hexes used for close-up illustrations. Natural Earth land borders and country names provide context beyond the Dutch board. Names follow the Place labels control and fade at close zoom. Rebuild them with `python3 scripts/prepare_country_context.py`. The North Sea extends into the surrounding Natural Earth coastline; wave marks and coastal tints are decorative. Select a hex for its land-use mix.

## Production build and deployment

The ready-to-upload archive is `releases/nederland-civ.tar.gz`. Extract it into an empty document root, or publish the contents of `dist/` on an HTTPS static host. The site also works under a subdirectory such as `/atlas/`. The frontend runs entirely in the browser.

To rebuild from this directory, install Node.js 20+ and run:

```sh
npm ci
npm run build
```

For an upload archive run `npm run package` (also requires Python 3). Preview the built site with `python3 scripts/serve_atlas.py --directory dist --port 4187`. On a static hosting service, set the build command to `npm ci && npm run build` and the publish directory to `dist`.

The build stages a fresh output directory, combines and minifies the scripts, fingerprints the script and stylesheet, and copies the runtime survey tiles and images. Enable HTTP Brotli or gzip for HTML, CSS, JS and JSON on the host. Set `Cache-Control: no-cache` for the HTML and stable `data/` URLs, and `public, max-age=31536000, immutable` for `assets/`. Deploy complete releases together. For in-place uploads, upload assets and data first and HTML last. Keep earlier fingerprinted assets through the rollout. To retain saved archaeological finds, keep the same public origin across releases.

### Live feeds on a production host

The static board works immediately. For current observations, serve the following JSON paths relative to the atlas. Use a persistent directory mapped to `live/` or sync these files from a collector host. Keep this directory outside the generated `dist/` so rebuilding the frontend preserves it. Serve the snapshots with `Cache-Control: no-store`.

| Path | Producer on the collector host | Schedule |
| --- | --- | --- |
| `live/trains.json` | `python scripts/live_trains.py OUTPUT` (pyzmq, pyproj) | Continuous |
| `live/wind.json` | `python scripts/wind_observations.py OUTPUT` (pyproj) | Every ten minutes |
| `live/rivers.json` | `python scripts/river_levels.py OUTPUT` (Python standard library) | Every ten minutes |

Use the destination file path for `OUTPUT` and create its parent directory first. The existing LAN collectors already write these three files under `~/.local/share/nederland-civ/public/live/`. A static-only host can receive updates from those collectors separately from frontend releases.

### Publishing live trains over SFTP

The production atlas uses the LAN collector as its train source. On that host, the user service `nederland-civ-publish-trains.service` keeps an SFTP connection open and publishes changed snapshots to the deployed atlas’s `live/` directory. The previous complete snapshot stays available while the new one takes its place. The service reconnects after failures. Live positions expire if the collector host sleeps or loses its connection.

To install the publisher on a collector host with the same project layout, create a Python virtual environment at `~/.local/share/nederland-civ/publisher-env` and install `paramiko` there. Keep the SFTP credentials in the ignored, owner-readable `prod.env` in the project directory. The service reads `DEPLOY_PROTOCOL`, `DEPLOY_HOST`, `DEPLOY_PORT`, `DEPLOY_USERNAME`, `DEPLOY_SSH_KEY_PATH`, `DEPLOY_PASSWORD` (key passphrase), and `DEPLOY_DOCUMENT_ROOT` (the atlas directory). Verify the server’s SSH host key in the collector user’s known hosts before starting.

```sh
install -m 644 scripts/systemd/nederland-civ-publish-trains.service ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now nederland-civ-publish-trains.service
```

The production wind ribbons use the same SFTP settings. The collector writes `live/wind.json` every ten minutes. Install the `nederland-civ-publish-wind.service` and `.timer` files from `scripts/systemd/` into the user systemd directory, reload systemd, and enable the timer. It uploads the snapshot one minute after each scheduled collection. Run the publisher service once to populate a new deployment immediately.

## Open on the local network

On the same private LAN as the Windows host, open **<http://192.168.1.189:4186/>**. On the host itself, <http://127.0.0.1:4186/> also works.

This installation uses the WSL user service `nederland-civ.service` to serve the bundled atlas assets. Check it with `systemctl --user status nederland-civ` or restart it with `systemctl --user restart nederland-civ`. The host and WSL need to be running. Windows forwards the private Ethernet address on TCP 4186 to its loopback address, where WSL's localhost forwarding reaches the service. If the Ethernet address changes, update the Windows port-proxy listener and firewall rule and use the new address in the URL.

## Run a standalone copy locally

From this directory, run `python3 scripts/serve_atlas.py --directory . --port 4186` and open <http://127.0.0.1:4186/>. The bundled atlas works without API keys, a build step or external map requests.

## Explore

Search a town or village in the place finder and press Enter. For namesakes choose the entry with its municipality. You can also search the original coastal neighbourhoods by name or CBS code. Select a place on the overview to zoom straight to it. Pinch, scroll or use the zoom buttons to change scale. Drag to pan. With the chart focused, the arrow keys pan and the plus and minus keys zoom. **Fit country** returns to the national overview. Copy the browser address or the **Link to this view** field under **Map key** to reopen the same centre, relative zoom, selection, roads and label settings. Back and Forward revisit selections. Share the LAN address when opening the link on another device.

Enable **Railways** in the bottom bar, then open **Map key** and enable **Live NS trains**. Click or tap a yellow train to see its recent two-minute GPS trail, reported speed, heading and nearest settlement. When an InfoPlus journey matches the service number and day, the panel adds its type, destination and next stop with available scheduled and expected arrival times in Europe/Amsterdam. Click a mapped Dutch stop to centre its station. Station coordinates come from the Rijden de Treinen September 2023 station directory. Turning off Railways also turns off train updates. The live layer reads the latest GPS snapshot from `live/trains.json`. On the LAN host, `nederland-civ-trains.service` runs `scripts/live_trains.py OUTPUT` with pyzmq and pyproj installed in a separate environment. For a standalone installation, point OUTPUT to `live/trains.json` in the served directory and keep the collector running. It shares one best-effort NDOV InfoPlus connection across all clients. The browser polls every five seconds while the layer is visible. GPS fixes expire after two minutes.

The **Railways** switch shows in-use Kadaster TOP250NL train lines. Enable it independently of roads or share the view with `rail=1` in the URL fragment. Regenerate the network with `python3 scripts/prepare_railways.py`.

The **Main roads** checkbox highlights motorways on the board. Zoom in to see numbered main N-roads as well. **Place labels** controls automatic settlement names. Country, regional, local and close views admit places from 100,000, 25,000, 5,000 and 1,000 residents respectively. Provincial capitals qualify at every scale. The selected place keeps its label. Where labels compete, selection takes priority, then larger settlements get the first available banner positions. Smaller settlements can show a clickable miniature before their name fades in. Label eligibility uses a small zoom buffer and fade.

The gazetteer estimates population within each BAG woonplaats boundary from CBS 2024 neighbourhood counts. When a neighbourhood straddles a boundary, its population is divided by area. Places near a cutoff may therefore fall on either side. The place finder includes landmarks such as ports and islands.

Settlement miniatures show a village below 5,000 estimated residents, a town from 5,000 and a dense city from 100,000. Seventeen cities have distinct silhouettes, including Amsterdam canal houses, Utrecht’s Dom Tower, an industrial Eindhoven skyline, Rotterdam at Coolsingel and Delft at the Markt. The Hague shows the Ridderzaal and Hofvijver, Groningen the Martinitoren, Maastricht the Sint Servaasbrug, and Leeuwarden the leaning Oldehove. Zwolle shows the Sassenpoort, Arnhem the John Frost Bridge, Middelburg its Gothic town hall and Almere the Kunstlinie. Leiden shows De Valk, Gouda its Gothic town hall, Sneek the Waterpoort and Hilversum the Dudok town hall. Each surveyed settlement’s panel pairs its miniature with a north-up map of its BAG footprint. Select any settlement marker or name for its estimated population and municipality. The selected banner and country-scale city banners display a compact population estimate. Sector names appear on selection and on larger cities at close zoom. Search also selects villages below the automatic label threshold. Select a nearby hex for its local land-use mix. The river layer follows TOP250NL banks and lines for the Rhine–Meuse branches, the Rotterdam outlet and selected tributaries. The exported shapes use 12 m simplification.

City selection frames the BAG woonplaats beside the detail panel (above it on phones) and dims the surrounding terrain. District buttons highlight the nearest surveyed hex of each type. Selecting a mapped site or tapping a surveyed district inside the boundary keeps the settlement open. **Show whole settlement** reframes the outline, and closing the panel restores the previous map position. Towns smaller than the grid can have an outline with no eligible centres. TOP10NL built-up coverage determines the illustrated block density on urban tiles. Regenerate the data with `python3 scripts/prepare_city_board.py` after refreshing towns or the district grid (Shapely 2). A LAN installation must serve the `data/city-board/` directory.

University caps and green hospital crosses appear at regional zoom. The finder includes one site per UNL member university and 112 general, academic and children’s hospital locations from the March 2026 RIVM list. Co-located hospital departments link to one another in their detail panels. The site directory is served locally from `data/topo/institutions.js`.

### South Holland landmarks

- **Delft** opens on the Markt, between the Nieuwe Kerk and the old town hall. [Delft visitor guide](https://www.indelft.nl/nl/locaties/2193263988/markt)
- **The Hague**, also searchable as **Den Haag**, looks across the Hofvijver from the Lange Vijverberg. [Hofvijver](https://denhaag.com/en/hofvijver)
- **Westduinpark** marks the De Savornin Lohmanpad through the coastal dunes. [Westduinpark](https://denhaag.com/en/westduinpark)
- **Scheveningen** marks the fish auction on Visafslagweg beside the harbour. [The Hague visitor guide](https://denhaag.com/en/visafslag-scheveningen)

Landmark coordinates follow the [PDOK address and street index](https://api.pdok.nl/bzk/locatieserver/search/v3_1/ui/). Use **Fit country** to see the full survey extent.

## Data and hosting

The site reads local static files. On first view it loads the national board summary, district artwork, national terrain backdrop and interface. The motorway overlay loads when enabled. The settlement index supplies labels and search. Regional detail arrives in 20 km tiles.

- [National topography](data/NATIONAL_TERRAIN.md)
- [National population and town index](data/NATIONAL_CBS.md)
- [National land use](data/NATIONAL_USE.md)
- [Coastal terrain and footprints](data/TERRAIN.md), [coastal land use](data/LAND_USE.md) and [neighbourhood definitions](data/CBS.md)

### Illustrated board

The board represents each regional hex by its largest land-use class. A port or greenhouse district takes priority when it covers at least 20% of the hex. Regional food land combines farming and glasshouses, industry land combines business and port sites, and settlement land is urban land. These are shares of mapped area. Settlement centres use pale paving and a dark edge. Where TOP250NL records a church, castle, water tower, lighthouse, stadium or station within 1.2 km of the seat and inside the BAG boundary, a schematic silhouette stands on the centre tile. The symbol represents the building type. Sailboats are decorative. Turn on **Main roads** to trace the underlying geography.

Districts use geometric hex artwork drawn in `board.js`. Fields, buildings and water vary by cell within a common palette. The district inspector uses the selected cell’s artwork.

Within nature districts, woodland artwork requires at least 30% sampled CBS forest cover. Coastal dune artwork requires at least 30% open dry natural terrain, more dry cover than forest, and a centre within 4 km of the mapped North Sea. This symbol includes dry coastal terrain such as beaches. Other nature and recreation cells keep their existing artwork. Flevoland farmland uses aligned field strips. Water cells inside Zeeland use tidal artwork where their centres fall in TOP250NL sea or Oosterschelde water polygons. Province outlines use Kadaster TOP250NL.

Run `python3 scripts/prepare_board.py` after refreshing the national or coastal survey counts, then `python3 scripts/prepare_landscapes.py` with NumPy and Shapely 2 for landscape symbols and provinces, and `python3 scripts/prepare_rivers.py` with Shapely 2 after refreshing the TOP250NL GeoPackage.

Rebuild the board backdrop with `python3 scripts/prepare_board_backdrop.py` after regenerating the national terrain and district grid (Pillow, NumPy, Shapely and pyproj).

The production build includes the runtime assets. The original complete coastal rasters and neighbourhood extract are regeneration inputs. After refreshing those inputs, run `python3 scripts/tile_coast.py` with Pillow and Shapely 2 to rebuild their regional tiles and search index.

Settlement panels compare municipal workplace employment with the Netherlands (CBS table 83582NED, December 2024, NL01). The featured sector has the highest municipal share divided by its national share among individually reported SBI sections A–S. The Rotterdam and Delft pilot retains its port and education sectors. All settlements in a municipality use the same workplace data. Job counts are published to the nearest hundred; relative rankings in small municipalities are sensitive to rounding. Rebuild the static asset with `python3 scripts/prepare_employment.py` and serve `data/employment.json`.

Country-scale relief is baked from Mapzen Terrarium elevations and RVO’s final 2025 BRP crop parcel register by `scripts/prepare_relief.py` (NumPy, Pillow, pyproj and Shapely). Mapped grassland, cereals, maize and other crops tint agricultural hexes. Northwest lighting combines local and broad slopes. Both effects fade into the illustrated districts at regional zoom. Port, glasshouse and industrial districts use varied schematic lots. Crane and glasshouse symbols mark matching district cells at Maasvlakte, Europoort and Westland.

### Mill heritage, reclaimed land and river levels

Settlement views show the RCE mill inventory inside each BAG settlement boundary. Land hexes show the reclaimed lake and drainage date or period where their centre falls inside an RCE reclamation polygon. Rebuild both static datasets with `python3 scripts/prepare_heritage.py` using Shapely 2 and the BAG boundary cache from the city board build. [Mill inventory](https://data.overheid.nl/dataset/82029-molens) · [Reclaimed lakes](https://data.overheid.nl/dataset/11118-droogmakerijen)

Selected river cities show measured water levels relative to Normaal Amsterdams Peil (NAP). The station list is in `data/topo/river-gauges.json`. To refresh the feed on the LAN host, create the public `live/` directory, copy `scripts/systemd/nederland-civ-water.{service,timer}` into `~/.config/systemd/user/`, run `systemctl --user daemon-reload` and enable the schedule with `systemctl --user enable --now nederland-civ-water.timer`. Run `systemctl --user start nederland-civ-water.service` for an immediate reading. [Rijkswaterstaat Waterinfo](https://waterinfo-extra.rws.nl/data-sites/waterinfo/)

The country view draws district artwork from a transparent national texture and fades into the individual hex sprites as you zoom in. Rebuild the texture after changing district sprites, coverage or terrain using `node scripts/prepare_district_texture.cjs <running-atlas-url>`. The generator requires playwright-core and Chromium. Set `CHROMIUM_PATH` when using a system Chromium installation. Serve the resulting `data/topo/district-texture.webp` with the other map assets.

Archaeological finds in nine municipalities link to the public PAN catalogue at municipality scale.

Wind is an optional map-key layer. The host refreshes measured station wind every ten minutes from [Buienradar.nl](https://www.buienradar.nl). Install the wind service and timer from `scripts/systemd/` alongside the water units and enable `nederland-civ-wind.timer`. The collector uses the existing train collector Python environment with pyproj. Readings older than 30 minutes appear faded.

### Crops on the board

Zoom into farmland to see a geometric crop illustration, or select a hex to see its two largest registered crops by area. The percentages use declared crop and grassland area inside that hex. A crop can also be inspected by selecting a district hex in City View.

The source is the [final RVO 2025 BRP parcel survey via PDOK](https://service.pdok.nl/rvo/gewaspercelen/atom/downloads/brpgewaspercelen_definitief_2025.gpkg). Run `python3 scripts/prepare_crops.py /path/to/brpgewaspercelen_definitief_2025.gpkg` with NumPy and Shapely 2 to rebuild `data/topo/crops.json`. The generator clips parcel polygons to the RD New hex grid, combines declared variants of the same crop and ranks their area before rounding. Only the compact index is served to browsers.
