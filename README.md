# Flight Tracker

**Look up, then look it up.** Flight Tracker is a self-hosted web app that shows every aeroplane and helicopter
around an address or GPS position on a live, animated, fully vector-rendered map, so you can work out exactly what
just flew over your house.

It runs as a single container (built for a Synology NAS), needs no login and no paid accounts, and works with free,
public, near-real-time ADS-B data.

![Flight Tracker radar view in the dark theme](docs/screenshots/radar-dark.webp)

| Welcome                                         | Light theme                                       |
| ----------------------------------------------- | ------------------------------------------------- |
| ![Welcome screen](docs/screenshots/welcome-dark.webp) | ![Radar view, light theme](docs/screenshots/radar-light.webp) |
| **3D sky view and "look up" finder**            | **Settings**                                      |
| ![3D view with the sky finder](docs/screenshots/sky-3d-dark.webp) | ![Settings drawer](docs/screenshots/settings-dark.webp) |

## Features

- **Any address or GPS point.** Type an address or place, or paste coordinates (`-33.94, 151.17`,
  `33°56'S 151°10'E`), then press **Apply**. Previously used locations are kept in a dropdown, and you can
  rename, pin or delete them.
- **Beautiful vector map, no tile images.** Roads, coastlines, water, buildings and place names are drawn with
  WebGL from OpenStreetMap vector tiles, with hand-tuned dark and light styles, hillshading and 3D buildings.
- **Live, animated traffic.** Aircraft glide smoothly between position reports, are coloured by altitude and
  drawn with type-specific silhouettes (airliners, jets, props, gliders, helicopters with spinning rotors).
- **Aircraft that look like the real thing.** About 110 aircraft types are drawn to scale from their real
  planforms (wing sweep, engines, winglets, T-tails, propellers, the 747 hump), painted in stylised liveries for
  about 130 airlines (Qantas, Jetstar, Virgin Australia, Rex, Emirates, British Airways and more). In 2D they are
  top-down scale models with an altitude halo. In 3D they are textured models with fin art and fuselage titles.
  Switch back to altitude-coloured silhouettes with **Aircraft: Livery / Altitude** in Map layers or Settings.
- **Flight paths.**
  - Where it has been: a fading trail, plus the full flight track for the selected aircraft.
  - Where it is going: a predicted path from its current track and turn rate.
  - Where it is flying: an origin-to-destination route arc.
- **Rich hover cards and detail panel.**
  - Who and what: registration, operator, aircraft type and photo.
  - Where to: route and flight progress.
  - Live telemetry: altitude, vertical rate, speeds, Mach, heading, squawk, autopilot targets, wind and
    temperature aloft, signal source and more.
- **"Spot it in the sky".** For every aircraft you get the compass bearing and elevation angle to look along, the
  line-of-sight distance and its closest approach to you. The **Sky view** plots everything above your horizon.
  Optional **overhead alerts** (with sound) tell you when something passes high overhead.
- **2D radar and 3D sky views.** Aircraft fly at their true altitude above the terrain in 3D, with shadows and
  altitude stalks.
- **Configurable updates and refreshes.** Choose the live refresh interval, how long unseen aircraft linger, how
  often details and routes are re-fetched, the trail length, predicted-path length, search radius, labels and more.
- **Light, dark and auto themes**, aviation or metric units, and a reduce-motion mode.
- **Automatic failover between data sources**, with per-source status, quota meters and ordering in Settings.
- **A hidden memorial.** Type `easter egg MH370` into the location search or the aircraft filter to fly to the
  presumed resting place of Malaysia Airlines Flight 370, which disappeared on 8 March 2014 with 239 people on board.
  The memorial includes:
  - an artist's impression of the wreckage
  - a replay of the known and reconstructed flight path and its altitude
  - the seven Inmarsat satellite arcs
  - the search areas and the debris found ashore
  - a timeline, and links to the investigations and reporting it draws on

  The southern track and the wreck location (CSIRO's 2017 drift estimate) are reconstructions; the aircraft has
  never been found.

## Accounts: what do I need to register for?

**Nothing is required.** Out of the box Flight Tracker uses free, keyless, public feeds. These are the optional
extras:

| Account                                                   | Needed?                                  | What it gives you                                                                                                                         |
| --------------------------------------------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| [OpenSky Network](https://opensky-network.org) API client | **Recommended** (free)                   | Raises the OpenSky fallback from about 400 to about 4,000 credits a day, with 5 s instead of 10 s resolution.                             |
| [adsb.lol](https://api.adsb.lol) API key                  | Optional (free)                          | adsb.lol currently works without a key. A key doubles the app's daily adsb.lol budget (500 to 1,000 requests), used for full flight tracks. |
| ADS-B Exchange (RapidAPI) or FlightAware AeroAPI          | Not needed (paid)                        | Commercial feeds. Not integrated yet, but the provider interface is designed for them.                                                    |
| Your own ADS-B receiver (RTL-SDR plus readsb)             | Not needed                               | The best possible local coverage and latency. A natural future data source.                                                               |

### Creating an OpenSky API client

1. Create a free account at [opensky-network.org](https://opensky-network.org) and sign in.
2. Open **My OpenSky → Account** and create an **API Client**.
3. Put the client ID and secret into `OPENSKY_CLIENT_ID` and `OPENSKY_CLIENT_SECRET` in your `.env` file.

## Deploying to a Synology NAS

You need DSM 7.2 or later with **Container Manager** on an Intel or AMD (x86-64) model. There are two ways to
deploy:

- **[Prebuilt package](synology/INSTALL.md) (recommended).** Download the `flight-tracker-synology-<version>-amd64.zip`
  package (or build it yourself with [`synology/build-package.ps1`](synology/build-package.ps1), which needs Docker on
  your PC), upload it to the NAS, import the image and start it. Nothing is compiled on the NAS, so it takes seconds
  and works on any x86-64 model. Full steps: [synology/INSTALL.md](synology/INSTALL.md).
- **Build on the NAS from source.** The NAS builds the image itself from the source code, so no container registry,
  token or extra account is needed. The build peaks at about 1 GB of RAM, so the NAS needs at least 2 GB.

### Building the prebuilt package (on your PC)

With Docker running locally:

```powershell
.\synology\build-package.ps1            # → synology\flight-tracker-synology-1.0.0-amd64.zip
.\synology\build-package.ps1 -Version 1.2.0
```

The script builds the image for `linux/amd64` from the repository root, exports it with `docker save` and zips it
together with `docker-compose.yml`, `.env.example` and `INSTALL.md`. It also leaves the image tar on its own
(`synology/flight-tracker-<version>-amd64.tar`) for loading into Docker Desktop on Windows with
`docker load -i`. Then follow [synology/INSTALL.md](synology/INSTALL.md) to import and run it on the NAS.

### Building on the NAS from source

#### 1. Copy the source to the NAS

1. Get the source on your PC: `git clone https://github.com/slilley_inta/flight_tracker.git`, or on GitHub choose
   **Code → Download ZIP** and extract it.
2. In **File Station**, create a folder such as `docker/flight-tracker` and upload the contents of the source folder
   into it, so that `Dockerfile` and `docker-compose.yml` sit directly inside `docker/flight-tracker`.
3. Optionally, upload [`.env.example`](.env.example) renamed to `.env` and fill in your OpenSky client, time zone
   or a different port.

#### 2. Create the project

1. In **Container Manager → Project → Create**:
   - Give it a name, e.g. `flight-tracker`.
   - Choose the `docker/flight-tracker` folder as the path.
   - Select **Use existing docker-compose.yml**.
   - Click through to **Done**. You can skip the Web Station portal.
2. The first build downloads Node.js and the app's packages and compiles everything, which takes a few minutes on a
   NAS. The project log shows its progress, and the container starts when it finishes.
3. Open **`http://<nas-ip>:8650`**.

#### 3. Updating

1. Replace the files in `docker/flight-tracker` with the new source. Keep your `.env` (and your `data` folder, if
   you [moved the data there](#storing-data-in-a-shared-folder)).
2. In **Container Manager → Project → flight-tracker → Action**, choose **Build**. Saved locations and settings are
   kept.
3. Optionally, tidy up the previous image under **Image → Remove unused images**.

Or over SSH (enable it under **Control Panel → Terminal & SNMP**):

```sh
cd /volume1/docker/flight-tracker
sudo docker compose up -d --build
```

### Storing data in a shared folder

Saved locations, settings and the aircraft-details cache live in `/data`. By default that's a named Docker volume,
which needs no setup and survives rebuilds. To keep the data in a NAS folder instead (for example to include it in
Hyper Backup):

1. Add `FT_DATA=./data` to your `.env`.
2. The container runs as the unprivileged user 1000, so create the folder and give it to that user:

   ```sh
   sudo mkdir -p /volume1/docker/flight-tracker/data
   sudo chown 1000:1000 /volume1/docker/flight-tracker/data
   ```

3. Choose **Action → Build** on the project.

### Behind the DSM reverse proxy (optional)

To serve it at a host name (for example `https://flights.example.com`):

1. Add a rule under **Control Panel → Login Portal → Advanced → Reverse Proxy** pointing at `localhost:8650`.
2. Under **Custom Header → Create**, add the **WebSocket** headers. Live updates use a WebSocket at `/ws`.

## Configuration

Almost everything is configured in the app's **Settings** drawer and saved on the server. The container reads
these environment variables, all of them optional:

| Variable                                     | Default                       | Purpose                                                                                       |
| -------------------------------------------- | ----------------------------- | --------------------------------------------------------------------------------------------- |
| `FT_PORT`                                    | `8650`                        | Host port, in `docker-compose.yml` only.                                                      |
| `FT_DATA`                                    | a named volume                | Where `/data` is stored, in `docker-compose.yml` only. Set it to a folder such as `./data`.   |
| `TZ`                                         | `Australia/Sydney`            | Time zone for logs.                                                                           |
| `LOG_LEVEL`                                  | `info`                        | `fatal`, `error`, `warn`, `info`, `debug`, `trace` or `silent`.                               |
| `OPENSKY_CLIENT_ID`, `OPENSKY_CLIENT_SECRET` | none                          | OpenSky API client (see above).                                                               |
| `ADSBLOL_API_KEY`                            | none                          | adsb.lol API key.                                                                             |
| `ADSBLOL_DAILY_QUOTA`                        | 500, or 1,000 with a key      | Override the adsb.lol daily request budget.                                                   |
| `CONTACT_EMAIL`                              | none                          | Added to the User-Agent sent to the free APIs, so operators can reach you. A polite courtesy. |
| `NOMINATIM_FALLBACK`                         | `false`                       | Also use OpenStreetMap Nominatim when Photon finds nothing.                                   |
| `PROVIDERS`                                  | all, in the order set in the UI | Comma-separated live sources to use. `mock` switches to simulated traffic.                  |
| `MOCK_AIRCRAFT`                              | the built-in demo fleet       | Size of the simulated fleet when `PROVIDERS=mock`. Extra aircraft are generated for load testing. |
| `PORT`, `HOST`, `DATA_DIR`                   | `8080`, `0.0.0.0`, `/data`    | Inside the container. There is normally no reason to change them.                             |

The in-app settings cover:

- **Appearance:** theme, units, start in 2D or 3D, aircraft style (airline livery or altitude colours), terrain,
  3D buildings and terrain, altitude exaggeration, reduce motion.
- **Updates and refreshes:** live refresh interval (2–60 s, default 5 s), how long unseen aircraft linger, and how
  long details and routes are cached.
- **Map and flight paths:** search radius (5–250 nm), trail length, predicted-path length, routes (off, selected
  or all), labels, airports, range rings, ground traffic.
- **Overhead alerts:** on or off, the elevation threshold, sound, and your height above sea level.
- **Live data sources:** order, enable or disable each one, with status and quota.

## Data sources and attribution

| What                     | Source                                                                                                                                                                                             |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Live positions           | [adsb.fi](https://adsb.fi) open data (personal, non-commercial use), [adsb.lol](https://adsb.lol) (ODbL), [OpenSky Network](https://opensky-network.org)                                         |
| Full flight tracks       | adsb.lol traces                                                                                                                                                                                    |
| Aircraft details, routes | [adsbdb](https://www.adsbdb.com), [hexdb.io](https://hexdb.io), adsb.lol route set                                                                                                                 |
| Aircraft photos          | [airport-data.com](https://www.airport-data.com)                                                                                                                                                   |
| Address search           | [Photon](https://photon.komoot.io) by komoot (OpenStreetMap data), with optional [Nominatim](https://nominatim.org)                                                                              |
| Map                      | [OpenFreeMap](https://openfreemap.org) vector tiles ([OpenMapTiles](https://openmaptiles.org) schema), © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors                    |
| Terrain                  | [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) on AWS Open Data (Mapzen Terrarium encoding)                                                                                         |
| Airports and heliports   | [OurAirports](https://ourairports.com/data/) (public domain), bundled in the image                                                                                                               |

The server polls only while a browser is watching an area. Several open tabs on the same area share one poller,
and every source is rate-limited and paced so its free daily allowance lasts the whole day. Aircraft details are
cached in a local SQLite database.

## Development

You need Node.js 24 (see [`.nvmrc`](.nvmrc)).

```sh
npm ci
npm run dev:mock     # simulated traffic, no network calls for flight data → http://localhost:5173
npm run dev          # live data
npm run build        # production build of the web app and server
npm start            # serve the production build → http://localhost:8080
npm run check        # lint, typecheck and unit tests
npm run test:e2e     # Playwright end-to-end tests (run `npm run build` first)
docker build -t flight-tracker .
```

The repository layout:

```
apps/server     Fastify API: providers and failover, area pollers, enrichment, geocoding, WebSocket, SQLite store
apps/web        React + Vite + Tailwind UI; MapLibre GL map with a deck.gl scene for aircraft, trails and paths
packages/shared Types, settings schema and aviation maths shared by both
e2e             Playwright end-to-end tests (run against the mock provider)
scripts         Dev runner and the OurAirports data builder (npm run data:airports)
```

CI (`.github/workflows/ci.yml`) runs lint, typecheck, unit tests and the end-to-end suite, then builds the image with
the classic Docker builder (as Container Manager does) and smoke-tests it. Your GitHub enterprise currently disables
GitHub-hosted Actions runners for this repository, so these runs fail straight away until an administrator allows
them. Enterprise-managed accounts also can't publish packages to a personal namespace, which is why the NAS builds
the image itself rather than pulling it from a registry.

## Troubleshooting

- **No aircraft appear.** Open **Settings → Live data sources** to see each source's status. The public feeds
  occasionally rate-limit or go down, and Flight Tracker fails over to the next one. A **Simulated traffic / DEMO
  DATA** badge in the status bar means the container is running with `PROVIDERS=mock`.
- **The map is blank.** The browser needs WebGL 2 (turn on hardware acceleration) and internet access to
  `tiles.openfreemap.org`.
- **The first view pauses for a couple of seconds.** On a browser's very first visit the GPU compiles the map
  shaders once. Browsers cache the result, so later visits start instantly.
- **The project build fails on the NAS.** Only applies to the build-from-source method: the build needs internet
  access to Docker Hub (`node` base images) and `registry.npmjs.org`. Check the project log in Container Manager,
  then choose **Action → Build** to retry. The prebuilt package method builds nothing on the NAS.
- **Permission denied on `/data`.** If you bind-mounted a NAS folder, run the `chown` in
  [Storing data in a shared folder](#storing-data-in-a-shared-folder).
- **Health check.** `http://<nas-ip>:8650/api/health` reports the version and status.
