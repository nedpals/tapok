# Tapok

Find tech meetups and community events in Davao without creating an account.

Tapok is a local-first event discovery client for [OpenAjang](https://openajang.nedpals.xyz). The name comes from the Cebuano/Bisaya word *tapok*, meaning "gathering."

Open [tapok.nedpals.xyz](https://tapok.nedpals.xyz) to browse upcoming Davao events right away. You can filter by community, tag, online format, or free admission, follow specific community feeds if you want your own schedule, and save events offline in your browser. When an organizer updates a venue, time, or status on their own site, Tapok checks their source directly so your saved copy stays current. You can also share `/event?url=...` links that render event preview cards in Messenger, WhatsApp, and other chat apps.

## For community organizers

You keep your event pages on your own site while making them easy for Davao attendees to find and follow.

1. Publish native OpenAjang HTML event pages, `.openajang.json` documents, and an Atom feed on your website. If your group currently posts on Meetup, Luma, or GDG, you can bridge those listings through a third-party OpenAjang converter such as Lintas.
2. Open an issue or pull request to add your feed to the Davao directory. Attendees can find your listings in `All Davao` and follow your feed through `Browse communities`. [Davao directory](./web/public/directory.davao.json)
3. Add a "Follow in Tapok" link or QR code to your site or event slides using `/?add=`:

```text
https://tapok.nedpals.xyz/?add=https%3A%2F%2Fexample.org%2Fevents.atom
```

You can also link to individual events with `/event?url=`. Tapok resolves the event on the server and injects Open Graph and Twitter meta tags so Messenger, WhatsApp, and other chat apps display the event title, date, venue, and poster:

```text
https://tapok.nedpals.xyz/event?url=https%3A%2F%2Fexample.org%2Fevents%2Fmeetup%2F
```

## How Tapok works

Organizers publish OpenAjang documents and Atom feeds on their own domains, and communities on Meetup, Luma, or GDG can be bridged through a third-party OpenAjang converter.

Tapok uses a Hono/Node retrieval proxy for publishers that do not allow cross-origin browser requests or conditional request headers. The proxy uses the OpenAjang resolver and feed libraries. The proxy fetches and validates event documents, aggregates configured directory feeds in memory with a short TTL, and injects link-preview metadata on `/event?url=...`. It runs without a central database.

Everything you follow or bookmark stays in your browser's IndexedDB along with HTTP validators and revision history. Saved events work offline and refresh when you come back online. Export a JSON backup of your saved events and feeds, or export your feed subscriptions as OPML 2.0.

### Scope in v0.1

Tapok ships as an installable PWA with light, dark, and system themes. The v0.1 release leaves out:

- User accounts, cloud sync, and central databases
- Built-in scrapers for external event platforms (third-party OpenAjang converters handle bridging)
- Recommendation algorithms and server-side push notifications

For the technical deep dive (Reader Engine, seams, `same_as` deduplication, provenance handling, and HTTP proxy endpoints), read [reports/architecture.md](./reports/architecture.md). For the visual system, tokens, and component conventions, read [DESIGN.md](./DESIGN.md).

## Quick start

Tapok requires Node.js `>=22.18` and `pnpm`.

```bash
pnpm install
```

Run the server and web client in separate terminals:

```bash
pnpm run dev:server
pnpm run dev:web
```

Vite runs on `http://localhost:5173` and proxies `/api` and `/demo` requests to the Hono server on `http://127.0.0.1:4321`.

### Commands

| Command | What it does |
| --- | --- |
| `pnpm run dev:server` | Starts the Hono retrieval proxy and `/demo` publisher on port `4321` with `tsx watch`. |
| `pnpm run dev:web` | Starts the Vite dev server on port `5173`. |
| `pnpm run check` | Runs server and web TypeScript checks (`tsc --noEmit`) and the Vitest suite. |
| `pnpm run build` | Builds the PWA to `dist/web` and compiles the server to `dist/server`. |
| `pnpm start` | Runs the production Node server from `dist/server/server/index.js`. |

## Self-hosting for your own city or community

You can deploy Tapok for any city or group by pointing it at your own `DirectoryManifestV1` JSON file.

### Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4321` | HTTP port for the Node server. |
| `DIRECTORY_URL` | Unset | Runtime URL to a `DirectoryManifestV1` JSON file aggregated by `GET /api/discover`. |
| `VITE_DIRECTORY_URL` | Unset | Build-time URL to a `DirectoryManifestV1` JSON file embedded into `dist/web` for `Browse communities` and `Follow communities` (cached locally for offline use). |

At startup, the server uses `DIRECTORY_URL` if set and otherwise looks for `VITE_DIRECTORY_URL` in the runtime environment. The browser uses the build-time value of `VITE_DIRECTORY_URL`. To use the bundled Davao directory, pass the deployed URL of `/directory.davao.json` as both `VITE_DIRECTORY_URL` at build time and `DIRECTORY_URL` at runtime.

### Community directory manifest

A directory file follows the `DirectoryManifestV1` schema in [shared/directory.ts](./shared/directory.ts). See [web/public/directory.davao.example.json](./web/public/directory.davao.example.json) for a working template.

Top-level fields:

- `version`: Must be `1`.
- `title`: Optional display name. Defaults to `"Community Directory"`.
- `updated_at`: Optional ISO 8601 timestamp for the last manifest update. Defaults to the time the manifest is read.
- `feeds`: Array of feed entries.

Each entry in `feeds` accepts:

| Field | Required | Notes |
| --- | --- | --- |
| `id` | Yes | Unique slug for the feed entry. |
| `title` | Yes | Community or feed display name. |
| `description` | No | Short plain-text summary shown in directory cards. |
| `feedUrl` | Yes | `http` or `https` URL to an OpenAjang Atom feed (native or converter-bridged). |
| `websiteUrl` | No | Community homepage URL. |
| `host` | No | Display host. Defaults to the host in `feedUrl`. |
| `role` | No | One of `publisher` (default), `community`, `directory`, or `converter`. |
| `sourcePlatform` | No | Upstream platform label for bridged feeds (such as `Meetup`, `Luma`, or `GDG`). |
| `tags` | No | Array of topic or location tags used for filtering. |
| `isSample` | No | Boolean (defaults to `false`). Marks sample feeds with a `Demo` badge. |

### Docker

The multi-stage [Dockerfile](./Dockerfile) builds `dist/web` and `dist/server` on `node:22-alpine`, installs production dependencies in the runtime image, and runs as the non-root `node` user. The server honors `X-Forwarded-Proto` and `X-Forwarded-Host` behind reverse proxies and serves both the PWA and `/api/*` from one origin.

```bash
docker build \
  --build-arg VITE_DIRECTORY_URL=https://tapok.example/directory.davao.json \
  -t tapok .

docker run --rm -p 4321:4321 \
  -e PORT=4321 \
  -e DIRECTORY_URL=https://tapok.example/directory.davao.json \
  tapok
```

Check container readiness at `GET /api/health`, which returns `{ "ok": true, "service": "tapok" }`.

## Built-in `/demo` publisher and deep links

For local testing without external network feeds, the server mounts a sample OpenAjang publisher under `/demo` with real `ETag`, `Last-Modified`, and `304 Not Modified` responses:

- `/demo/events.atom` and `/demo/indie-makers.atom`: Two sample community Atom feeds covering timed events, mixed free and paid tickets, a date-only TBA venue, a cancelled event, and a virtual session.
- `/demo/events/:slug/`: Sample HTML event pages with `<link rel="alternate">` discovery tags, matching `.openajang.json` documents, and square SVG cover posters.
- `/event?url=<event-url>`: Opens a single event page and injects server-side Open Graph and Twitter meta tags for chat link previews.
- `/?add=<feed-or-event-url>`: Opens the add-link sheet for a community feed or event URL, ready for QR codes and website links.

Without a configured directory, Tapok shows the built-in demo directory. Server-side Discover can also fall back to demos if a configured manifest fails to load and there is no cached result or last good manifest. Demo items carry a `Demo` badge, and you can clear saved demo events and followed demo feeds from your browser.

## Further reading and license

- [reports/architecture.md](./reports/architecture.md): Reader Engine, seams, `same_as` deduplication, provenance handling, and HTTP proxy endpoints.
- [DESIGN.md](./DESIGN.md): Visual tokens, typography, layout, components, and accessibility guidelines.
- [LICENSE](./LICENSE): MIT License.
