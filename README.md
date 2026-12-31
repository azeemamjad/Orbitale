# Orbitale

Orbitale turns a location history into a 1080p travel film on the device. The browser reads local files, finds nearby cities, renders a globe and encodes the MP4. The server serves static files. There are no accounts, API keys, analytics, uploaded files or database.

## Deploy with Dokploy

1. Create an **Application** using `https://github.com/azeemamjad/Orbitale`, branch `main`, build path `/`.
2. Select **Dockerfile** as the build type, `Dockerfile` at the repository root, context `.`. Leave the startup command and environment empty.
3. Add `orbitale.dev-link.cloud` under **Domains**, path `/`, internal port **80**. Use HTTPS with a valid certificate. If proxying through Cloudflare, use Full (strict) with a valid origin certificate. Keep third-party analytics, script injection and session replay disabled.
4. Deploy. `GET /health` should return `200 OK` with body `OK`. Open the site over HTTPS and run a short sample export. No volume is needed.

Local container check:

```sh
docker build -t orbitale .
docker run --rm -p 127.0.0.1:4180:80 orbitale
```

The Nginx configuration disables access logging and restricts requests with a Content Security Policy. Check DNS, proxy logging and scripts separately. The host can see normal HTTP request metadata, including IP addresses and which static assets were requested. Locations, city queries, filenames and rendered films are never added to requests. Downloaded and explicitly shared copies are outside the app's control.

## Work locally

Use Node 22.12 or later. `npm ci --ignore-scripts` skips a development-only FFmpeg download. Run `npm run dev`, `npm test`, and `npm run build`. Vite builds to `dist/`. Production uses packaged data, maps, audio and fonts without third-party requests.

### Import and film pipeline

- `src/worker.js` and `src/parse.js` read files in 512 KiB slices. JSON records are scanned individually, GPX/KML use SAX, and CSV uses a streaming field parser. Extract ZIPs before importing. Use the JSON export from Google Maps on iOS or Location services on Android. Older Takeout supports monthly semantic files and Records.json. GPX tracks, routes and waypoints, KML coordinates and gx:Track, and CSV with `date,city,country` or `timestamp,latitude,longitude` are supported. Use UTF-8 and ISO dates. Multiple exports are merged chronologically.
- `src/geo.js` uses a spatial grid of 31,857 GeoNames settlements. The worker discards low-accuracy fixes, groups nearby points, filters brief stops and collapses repeated cities. Raw signals are a fallback when semantic data produces no visits. Missing dates display as undated. Dates are displayed in UTC.
- Home uses Google home hints or visit frequency and dwell time. Manual entry defaults to the first place added. Hiding home removes stops within 25 km of the selected city centre before story generation. Check this guess and all visible stops. Home hiding cannot guarantee anonymity.
- `src/story.js` fits 6, 12 or 24 stops to the duration, preferring highlights, route endpoints, new countries and bigger trips. Mode uses available activity labels or estimates from time and distance. Totals use great-circle distances between included city centres. Routes are stylized; there is no street-level routing.
- `src/globe.js` projects the Earth with WebGL 2 and draws labels and arcs in Canvas 2D. The editor preview and export use the same time-based animation. The landing page uses a wide demo camera. A 1.5-second opening shows the longest leg before chronological playback. Segment boundaries follow a 120 BPM grid. The recap counts unique cities and countries, followed by a brief Orbitale invitation within the selected duration.
- Legs shorter than 650 km automatically use regional close-ups. `src/atlas.js` loads one worldwide Natural Earth file, then selects terrain, road and water detail locally. The map never requests tiles by location. Without this layer a simpler shaded background is used. Routes connect city centres, without exposing precise GPS trails. `python scripts/atlas.py` rebuilds the packed layer using Requests, Pillow and pyshp.
- The active route uses the theme colour. Completed legs stay red and move with the map, including after seeking. Compact regional films pull back to show the full route at the recap.
- `src/export.js` encodes exact frame timestamps with WebCodecs/MediaBunny and uses a local WebAssembly H.264 encoder when native encoding is unavailable. Optional AAC music is pre-rendered. Keep the tab open. A 60-second film at 60 fps requires 3,600 frames and more memory than the 15-second default.
- **Export under 10 MB** makes a second MP4 suitable for a 10 MB file budget. It uses 30 fps, 1080p for 15 seconds or 720p for 30 and 60 seconds. The encoder reserves space for music and MP4 metadata, checks the actual byte count, and retries at a lower bitrate up to twice. Downloads from this option must be strictly smaller than 10,000,000 bytes. The full-quality option keeps the selected frame rate and resolution.

### Sources and licences

Google's [Android instructions](https://support.google.com/maps/answer/14169818?hl=en&co=GENIE.Platform%3DAndroid) and [iPhone instructions](https://support.google.com/maps/answer/14169818?hl=en&co=GENIE.Platform%3DiOS) document the export paths. The parser was checked against [Dawarich's public Google fixtures](https://github.com/Freika/dawarich/tree/master/spec/fixtures/files/google) and the [legacy Semantic Location History reference](https://locationhistoryformat.com/reference/semantic/). Google does not guarantee a stable on-device schema.

See [asset credits](public/credits.txt), [third-party licences](public/third-party.txt) and [saxes licence](public/saxes-license.txt). The credits are linked from the privacy disclosure. `scripts/data.py` refreshes GeoNames and NASA assets. `scripts/texture.py` rebuilds the Earth textures. Both use Python, Requests, Pillow and NumPy. `scripts/score.py` synthesizes the original music with NumPy and FFmpeg. `node scripts/notices.js` assembles dependency notices.

### Validation

Use synthetic or public test data. Keep private location exports out of the repository.

```sh
npm test
node tests/huge.js
```

With Chrome installed, `npx playwright install webkit`, and the Docker container at `http://localhost:4180`:

```sh
node tests/flow.js
node tests/flow.js webkit
node tests/flow.js huge
node tests/flow.js long
node tests/manual.js
node tests/flow.js compact
node tests/flow.js compact webkit
node tests/flow.js compact long
node tests/manual.js compact
python tests/verify.py chrome-status webkit-status long-status manual-status
```

With `npm run dev` at localhost:5173:

```sh
node tests/screens.js
node tests/frames.js
node tests/regional.js
node tests/export.js
python tests/verify.py
```

The verifier uses PyAV and Pillow. It decodes downloaded MP4s and checks resolution, audio, frame count and timestamps. Local test media and screenshots go in `.cache/`, excluded from Git and Docker. The huge-file generator writes about 257 MB.

### Release limitations

Desktop Chrome and Playwright WebKit with mobile layouts exercise import through download. A real iPhone Safari and Android Chrome test is still required for touch interaction, file pickers, native sharing, thermal throttling and peak memory. The two-minute target is unverified on mid-range hardware. On each phone, try a real Timeline, confirm home masking, save a 15-second film with music, play it in Photos, and repeat with a large file. Check network activity for static GETs only.

Rural stops, airports, nearby borders, clipped tracks and missing dates can produce approximate or absent city names. Some unsupported records are skipped. Large individual JSON records over 32 million characters, more than 150,000 distinct clusters per file, encrypted backups and compressed archives are unsupported. The output MP4 is held in memory until saved. Browser memory pressure can interrupt long exports. WebGL 2 is required.
