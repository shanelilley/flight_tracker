# Flight Tracker on a Synology NAS (DSM 7.2+, AMD64)

This package installs Flight Tracker on a Synology NAS **without building anything on the NAS**.
It contains a prebuilt `linux/amd64` Docker image, so it works on any Intel or AMD (x86-64)
Synology model with **Container Manager** installed. Total download and disk use is about 200 MB.

| File                          | Purpose                                                              |
| ----------------------------- | -------------------------------------------------------------------- |
| `flight-tracker-<version>-amd64.tar` | The prebuilt container image (imported in step 1).            |
| `docker-compose.yml`          | Defines the container; imports the image, builds nothing.            |
| `.env.example`                | Optional configuration template (port, time zone, API keys).         |
| `INSTALL.md`                  | This file.                                                           |

> The same image tar is also distributed on its own as `flight-tracker-<version>-amd64.tar`
> (next to this zip), for loading into Docker Desktop on Windows — see
> [Running on Docker Desktop for Windows](#running-on-docker-desktop-for-windows).

## 1. Copy the package to the NAS

1. In **File Station**, create a folder such as `docker/flight-tracker`.
2. Upload the whole package zip into it and **extract** it there, so that
   `docker-compose.yml` and the `flight-tracker-*.tar` file sit directly inside
   `docker/flight-tracker`.
3. Optionally copy `.env.example` to `.env` in the same folder and edit it
   (port, time zone, OpenSky client, contact email — everything is optional).

## 2. Import the image

1. Open **Container Manager → Image → Services** (in some DSM versions: **Image → Add**).
2. Click **Add → Add from zip / Add file**, choose
   `flight-tracker-<version>-amd64.tar` and confirm. The import takes a minute or two.
3. When it finishes, the image appears as `flight-tracker` with tag `latest`.

> Over SSH instead (enable it under **Control Panel → Terminal & SNMP**):
>
> ```sh
> cd /volume1/docker/flight-tracker
> sudo docker load -i flight-tracker-*-amd64.tar
> ```

## 3. Create the project

1. Go to **Container Manager → Project → Create**:
   - Name it, e.g. `flight-tracker`.
   - Choose the `docker/flight-tracker` folder as the path.
   - Select **Use existing docker-compose.yml** and click through to **Done**.
     You can skip the Web Station portal.
2. Container Manager pulls nothing and builds nothing — it starts the imported image
   immediately, so the project is up in seconds.
3. Open **`http://<nas-ip>:8650`** (or your chosen `FT_PORT`).

> Over SSH instead:
>
> ```sh
> cd /volume1/docker/flight-tracker
> sudo docker compose up -d
> ```

## 4. Updating

1. Stop the project (**Container Manager → Project → flight-tracker → Action → Stop**).
2. Import the new image tar (step 2) and remove the old `flight-tracker:latest` image
   (**Image → Remove** — the old image keeps the tag until you do this).
3. Start the project again. Saved locations and settings are kept, because they live in
   the `flight-tracker-data` volume (or your `FT_DATA` folder).

## Storing data in a shared folder

Saved locations, settings and the aircraft-details cache live in `/data`. By default that's a
named Docker volume, which needs no setup and survives updates. To keep the data in a NAS
folder instead (for example to include it in Hyper Backup):

1. Add `FT_DATA=./data` to your `.env`.
2. The container runs as the unprivileged user 1000, so create the folder and give it to that
   user:

   ```sh
   sudo mkdir -p /volume1/docker/flight-tracker/data
   sudo chown 1000:1000 /volume1/docker/flight-tracker/data
   ```

3. Restart the project.

## Configuration

Everything optional can be set in `.env` next to `docker-compose.yml` (see `.env.example`):

| Variable                                     | Default              | Purpose                                              |
| -------------------------------------------- | -------------------- | ---------------------------------------------------- |
| `FT_PORT`                                    | `8650`               | Host port the web app is published on.               |
| `TZ`                                         | `Australia/Sydney`   | Time zone for logs.                                  |
| `LOG_LEVEL`                                  | `info`               | `fatal` … `trace` or `silent`.                       |
| `FT_DATA`                                    | a named volume       | Where `/data` is stored (see above).                 |
| `OPENSKY_CLIENT_ID`, `OPENSKY_CLIENT_SECRET` | none                 | Free OpenSky API client (recommended).               |
| `ADSBLOL_API_KEY`                            | none                 | adsb.lol API key (optional).                         |
| `CONTACT_EMAIL`                              | none                 | Added to the User-Agent sent to the free APIs.       |

Almost everything else is configured in the app's **Settings** drawer and saved on the server.

## Behind the DSM reverse proxy (optional)

To serve it at a host name (for example `https://flights.example.com`):

1. Add a rule under **Control Panel → Login Portal → Advanced → Reverse Proxy** pointing at
   `localhost:8650`.
2. Under **Custom Header → Create**, add the **WebSocket** headers. Live updates use a
   WebSocket at `/ws`.

## Running on Docker Desktop for Windows

The image tar works anywhere Docker runs, not just on the NAS. With Docker Desktop running:

```powershell
docker load -i flight-tracker-<version>-amd64.tar
docker run -d --name flight-tracker -p 8650:8080 flight-tracker:latest
```

Then open **`http://localhost:8650`**. The image is `linux/amd64`; Docker Desktop on Windows 11
runs it natively on Intel/AMD PCs (WSL 2 or Hyper-V backend). To keep saved locations and
settings between runs, add a volume: `-v flight-tracker-data:/data`.

## Troubleshooting

- **The image import fails.** Make sure you uploaded the `.tar` file (not the zip) and that
  Container Manager is installed. Re-extract the zip if the upload was interrupted.
- **No aircraft appear.** Open **Settings → Live data sources** to see each source's status.
  The public feeds occasionally rate-limit or go down, and Flight Tracker fails over to the
  next one.
- **The map is blank.** The browser needs WebGL 2 (turn on hardware acceleration) and
  internet access to `tiles.openfreemap.org`.
- **Health check.** `http://<nas-ip>:8650/api/health` reports the version and status.