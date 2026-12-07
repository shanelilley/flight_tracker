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

## Accounts: what do I need to register for?

**Nothing is required.** Out of the box Flight Tracker uses free, keyless, public feeds. These are the optional
extras:

| Account                                                   | Needed?                                  | What it gives you                                                                                                                         |
| --------------------------------------------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| [OpenSky Network](https://opensky-network.org) API client | **Recommended** (free)                   | Raises the OpenSky fallback from about 400 to about 4,000 credits a day, with 5 s instead of 10 s resolution.                             |
| GitHub personal access token                              | **Needed for the NAS** (free)            | Lets the NAS pull the image from the private GitHub Container Registry package. Alternatively, make the package public (see below).      |
| [adsb.lol](https://api.adsb.lol) API key                  | Optional (free)                          | adsb.lol currently works without a key. A key doubles the app's daily adsb.lol budget (500 to 1,000 requests), used for full flight tracks. |
| ADS-B Exchange (RapidAPI) or FlightAware AeroAPI          | Not needed (paid)                        | Commercial feeds. Not integrated yet, but the provider interface is designed for them.                                                    |
| Your own ADS-B receiver (RTL-SDR plus readsb)             | Not needed                               | The best possible local coverage and latency. A natural future data source.                                                               |

### Creating an OpenSky API client

1. Create a free account at [opensky-network.org](https://opensky-network.org) and sign in.
2. Open **My OpenSky → Account** and create an **API Client**.
3. Put the client ID and secret into `OPENSKY_CLIENT_ID` and `OPENSKY_CLIENT_SECRET` in your `.env` file.

## Deploying to a Synology NAS

Every push to `main` builds and publishes `ghcr.io/slilley_inta/flight_tracker:latest` (linux/amd64) with GitHub
Actions. You need DSM 7.2 or later with **Container Manager** on an Intel or AMD (x86-64) model.

### 1. Let the NAS pull the image

The repository is private, so its container package is private too. Choose one:

- **Make the package public (simplest).** Open the package on GitHub (**Your profile → Packages →
  flight_tracker → Package settings**) and change its visibility to **Public**. The source code stays private.
- **Or log the NAS in to GHCR.**
  1. On GitHub, open **Settings → Developer settings → Personal access tokens → Tokens (classic)**.
  2. Generate a token with only the `read:packages` scope.
  3. Enable SSH on the NAS (**Control Panel → Terminal & SNMP**), then run:

     ```sh
     ssh <your-dsm-user>@<nas-ip>
     sudo docker login ghcr.io -u slilley_inta   # paste the token as the password
     ```

### 2. Create the project

1. In **File Station**, create a folder such as `docker/flight-tracker`.
2. Upload [`docker-compose.yml`](docker-compose.yml) into it. Optionally also upload [`.env.example`](.env.example)
   renamed to `.env`, with your OpenSky client, time zone or a different port.
3. In **Container Manager → Project → Create**:
   - Give it a name, e.g. `flight-tracker`.
   - Choose the `docker/flight-tracker` folder as the path.
   - Select **Use existing docker-compose.yml**.
   - Click through to **Done**. You can skip the Web Station portal.
4. Open **`http://<nas-ip>:8650`**.

### 3. Updating

Over SSH, run:

```sh
cd /volume1/docker/flight-tracker
sudo docker compose pull && sudo docker compose up -d
```

Or, in Container Manager:

1. Under **Image**, select `ghcr.io/slilley_inta/flight_tracker` and choose **Update**.
2. Under **Project → flight-tracker → Action**, choose **Build**.

### Storing data in a shared folder

Saved locations, settings and the aircraft-details cache live in `/data`. The compose file uses a named Docker
volume, which needs no setup. To keep the data in a NAS folder instead (for example to include it in Hyper Backup):

1. Replace the volume line in `docker-compose.yml` with `- ./data:/data`, and delete the `volumes:` block at the
   bottom.
2. The container runs as the unprivileged user 1000, so give it the folder:

   ```sh
   sudo mkdir -p /volume1/docker/flight-tracker/data
   sudo chown 1000:1000 /volume1/docker/flight-tracker/data
   ```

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

- **Appearance:** theme, units, start in 2D or 3D, terrain, 3D buildings and terrain, altitude exaggeration,
  reduce motion.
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

CI (`.github/workflows/ci.yml`) runs lint, typecheck, unit tests and the end-to-end suite, then builds and pushes
the image to GHCR.

## Troubleshooting

- **No aircraft appear.** Open **Settings → Live data sources** to see each source's status. The public feeds
  occasionally rate-limit or go down, and Flight Tracker fails over to the next one. A **Simulated traffic / DEMO
  DATA** badge in the status bar means the container is running with `PROVIDERS=mock`.
- **The map is blank.** The browser needs WebGL 2 (turn on hardware acceleration) and internet access to
  `tiles.openfreemap.org`.
- **The first view pauses for a couple of seconds.** On a browser's very first visit the GPU compiles the map
  shaders once. Browsers cache the result, so later visits start instantly.
- **Permission denied on `/data`.** If you bind-mounted a NAS folder, run the `chown` in
  [Storing data in a shared folder](#storing-data-in-a-shared-folder).
- **Health check.** `http://<nas-ip>:8650/api/health` reports the version and status.
