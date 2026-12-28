# Tapok

Tapok is a local-first personal event reader for [OpenAjang](https://openajang.nedpals.xyz). The name comes from the Cebuano/Bisaya word *tapok*, meaning "gathering."

You can open `Discover` to browse upcoming events in Davao right away with no account or setup. From there, you can follow community Atom feeds, paste an OpenAjang event page or `.openajang.json` URL, save events offline in your browser's IndexedDB, share `/event?url=...` links with chat link previews, and check organizer sites for venue changes, postponements, and cancellations.

## How Tapok works with OpenAjang

An organizer publishes events on their own site as HTML event pages, `.openajang.json` documents, and `events.atom` feeds. Communities that only post on external platforms can be bridged through a third-party OpenAjang converter service such as Lintas, which outputs OpenAjang documents and Atom feeds without requiring scrapers inside Tapok. Tapok is an independent client built on `@openajang/core` (`0.1.0-rc.8`), `@openajang/feeds` (`0.1.0-rc.8`), and `@openajang/resolver` (`0.1.0-rc.8`).

Browsers block cross-origin conditional requests (`ETag` and `If-None-Match`) and fail on some redirect patterns. Tapok ships with a stateless Hono/Node proxy backed by `@openajang/resolver/node`. It fetches and validates event documents, aggregates discovery feeds in memory with a short TTL, injects Open Graph and Twitter meta tags on `GET /event?url=...`, and runs without a database.

## Capabilities and v0.1 scope

Included in v0.1:

- `Discover` (`/`) view with an `All Davao | Following` switcher, quick filters (`This week`, `Free`, `Online`, community filter, and `#tag`), and a two-tab mobile bottom dock (`Discover` | `My Events`) beside the `+` button. Switching to `Following` with no followed feeds opens `Follow communities`, which includes a `Follow all Davao communities` button, directory cards labeled as native or bridged, and an `Add any link` shortcut.
- Stateless discovery aggregation at `GET /api/discover` with a short-TTL in-memory cache over a configured `DirectoryManifestV1` feed list (`DIRECTORY_URL` or `VITE_DIRECTORY_URL`, falling back to built-in `/demo` feeds locally).
- Link sharing via `ShareEventSheet` (direct `/event?url=...` link, plain-text chat invite, native device share when available, Facebook/WhatsApp/X share intents, and original page link) paired with escaped server-side Open Graph and Twitter meta tags injected on `GET /event?url=...`.
- Native and bridged provenance labels: `refineInferredFeedRole` in `server/retrieval.ts` reclassifies a feed as `directory` when its `alternateUrl`, any entry's `eventUrl`, or any resolved `event.url` points to a different origin, `provenanceExtension.ts` parses `openajang:provenance-unstable` disclosures as self-asserted publisher metadata, and `sourceAttribution.ts` displays plain-language attribution on cards, `Browse communities`, and `EventPage`, with full details inside `ProvenanceDisclosure`.
- Universal URL lookup in `AddLinkSheet` that handles OpenAjang event pages, direct `.openajang.json` documents, and Atom feeds (with entry drill-in and recovery actions when a site has no feed yet).
- Batch feed-entry hydration on `POST /api/feed` (`resolveEntries` and `knownEntries`) to cut request count when subscribing or refreshing large feeds, plus CORS and `OPTIONS` preflight support on `/api/*` for custom self-hosted proxies.
- Local storage in IndexedDB for saved events, followed feeds, HTTP validators, provenance records, and revision history, with stale refresh on window focus and mobile `visibilitychange`.
- Conditional refreshes with `ETag` and `Last-Modified` (`304 Not Modified`, `200 OK`, `404` rediscovery from the retained HTML event page, `410 Gone` removal handling, and retry backoff).
- Side-by-side source conflict resolution when another origin or changed event ID appears, flagging changed registration or ticket URLs before you switch.
- Display behavior aligned with OpenAjang's consumer guide: escaped plain text (no HTML or Markdown rendering), date-only and tentative/TBA venue handling, viewer-local time zone conversion, action suppression on cancelled, past, and sold-out events, accurate pricing labels (`0.00` renders as `Free`, mixed tiers do not), OpenAjang `0.1` metadata fields, three separate timestamps (`updated_at`, Tapok check time, and feed entry `updated`), and `410 Gone` kept distinct from `Cancelled`.
- Continuous Upcoming and Past timelines with `eventId` deduplication (preferring publisher feeds over directories), `80x80` (`1:1`) cover thumbnails or date tiles, `Upcoming | Past` jump controls, infinite-scroll Past archive loading in batches of 20, and dedicated `/subscriptions` and `/settings` pages (theme switcher, Merge/Replace JSON backup, OPML 2.0 export/import, and custom proxy URL).
- Installable offline-capable PWA with light, dark, and system themes.

Out of scope for v0.1:

- User accounts, cloud sync, central databases, and server-side push notifications.
- Platform scraping inside Tapok itself (external platform conversion stays in third-party OpenAjang converters).
- Personalized recommendation feeds and social features.

## Quick start

Requires Node.js `>=22.18` and `pnpm`.

```bash
pnpm install
```

Run the server and web dev server in separate terminals:

```bash
pnpm run dev:server
pnpm run dev:web
```

The Vite dev server runs on `http://localhost:5173` and proxies `/api` and `/demo` requests to the Hono server on `http://127.0.0.1:4321`.

### Commands

| Command | Description |
| --- | --- |
| `pnpm run dev:server` | Starts the Hono retrieval proxy and demo publisher on port `4321` with `tsx watch`. |
| `pnpm run dev:web` | Starts the Vite dev server on port `5173`. |
| `pnpm run check` | Runs server and web TypeScript checks (`tsc --noEmit`) and the Vitest suite. |
| `pnpm run build` | Builds the PWA to `dist/web` and compiles the server to `dist/server`. |
| `pnpm start` | Runs the production Node server from `dist/server/server/index.js`. |

## Environment variables

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `4321` | HTTP port for the Node server. |
| `DIRECTORY_URL` | *(unset, falls back to built-in `/demo` feeds)* | Server-side `DirectoryManifestV1` JSON URL aggregated by `GET /api/discover` (see `web/public/directory.davao.json` and `web/public/directory.davao.example.json`). |
| `VITE_DIRECTORY_URL` | *(unset, falls back to built-in `/demo` directory)* | Optional static `DirectoryManifestV1` JSON URL used by the client for `Browse communities` and `Follow communities`, cached locally for offline use. |
| `VITE_SAMPLE_EVENT_URL` | `https://openajang.nedpals.xyz/examples/pycon-davao-2026.openajang.json` | Fallback event URL used if the sample feed cannot be reached on first run. |
| `VITE_SAMPLE_FEED_URL` | `<current origin>/demo/events.atom` | Atom feed URL used to populate the first-run sample event and built-in demo feed. |

To use the bundled Davao directory, set `DIRECTORY_URL` to the absolute URL of the deployed `/directory.davao.json` at runtime, and set `VITE_DIRECTORY_URL` to that same URL at build time so Vite embeds it in `dist/web`. Converted entries point at a third-party converter feed URL, for example `https://bridge.example.com/feed/https://luma.com/user/webdavao`.

## Self-hosting with Docker

Tapok builds as a single multi-stage `Dockerfile` running on `node:22-alpine` as the non-root `node` user. It compiles the static PWA (`dist/web`) and the Hono server (`dist/server`), installs production dependencies only in the final stage, honors `X-Forwarded-Proto` and `X-Forwarded-Host` behind reverse proxies, and serves the app and API from one origin.

```bash
docker build \
  --build-arg VITE_DIRECTORY_URL=https://tapok.example/directory.davao.json \
  -t tapok .

docker run --rm -p 4321:4321 \
  -e PORT=4321 \
  -e DIRECTORY_URL=https://tapok.example/directory.davao.json \
  tapok
```

Check readiness at `GET /api/health`, which returns `{ "ok": true, "service": "tapok" }`.

## Built-in demo publisher and deep links

The server mounts a sample OpenAjang publisher under `/demo` with real `ETag`, `Last-Modified`, and `304 Not Modified` handling:

- `GET /demo/events.atom`: sample community Atom feed (`Davao Open Web Demo Events`) with three events (one timed event with mixed free and paid tickets, one date-only event with a TBA venue, and one cancelled event keeping an old registration URL).
- `GET /demo/indie-makers.atom`: second sample Atom feed (`Davao Indie Makers Demo`) with two events (one in-person build session and one virtual demo session).
- `GET /demo/events/:slug/`: HTML event page with `<link rel="alternate">` discovery tags for the JSON document and Atom feed.
- `GET /demo/events/:slug/event.openajang.json`: OpenAjang `0.1` JSON document for that event.
- `GET /demo/posters/:slug.svg`: square geometric SVG cover posters (`720x720`) attached to three of the five demo events.
- `GET /demo/events/:slug`: `301` redirect to the trailing-slash URL.

### Shareable event links and deep links

Share a single event using `/event?url=`:

```text
https://tapok.example/event?url=https%3A%2F%2Fexample.org%2Fevents%2Fmeetup%2F
```

When a crawler or browser requests `GET /event?url=...`, `server/app.ts` resolves the event using a short-TTL cache and bounded timeout, then injects escaped Open Graph and Twitter meta tags into the HTML shell for link previews.

Open the add-link drawer for a community feed or event using `/?add=`:

```text
https://tapok.example/?add=https%3A%2F%2Fexample.org%2Fevents%2Fmeetup%2F
```

This format works for QR codes and "Follow in Tapok" links on organizer websites.

## Project structure

```text
├── server/          Stateless Hono retrieval proxy, /api/discover, OG injection, and /demo publisher
├── shared/          Request/response and DirectoryManifestV1 contracts shared between server and web
└── web/src/
    ├── app/         App entry, router, app tests, and TanStack Router routes/ (-shared/ shell)
    ├── features/    Feature slices (events, feeds, import, reader, settings)
    ├── lib/         Formatting, directory manifest, and search-param helpers
    └── ui/          Accessible @base-ui/react primitives styled with Tailwind v4 tokens
```

### Server (`server/`)

- `server/app.ts`: defines `GET /api/health`, `GET /api/discover`, `POST /api/inspect`, `POST /api/refresh`, `POST /api/feed`, CORS headers, per-IP sliding-window rate limiting (60 `POST` requests per minute by default), static asset serving, and Open Graph meta injection on `GET /event?url=...`.
- `server/retrieval.ts`: wraps `@openajang/resolver/node` and `@openajang/feeds/node` for SSRF protection, DNS pinning, redirect handling, `resilient` validation mode, Atom feed parsing and hydration, and `refineInferredFeedRole`.
- `server/discover.ts`: loads and validates `DirectoryManifestV1`, caches aggregated results in memory with stale-while-error fallback, and deduplicates events by canonical ID.
- `server/ogMeta.ts`: resolves and caches event metadata and injects escaped Open Graph and Twitter meta tags into `index.html`.
- `server/demo.ts`: serves the built-in `/demo` publisher fixtures.
- `server/index.ts`: starts the Node HTTP server.

### Feature slices (`web/src/features/`)

- `reader/`: Reader Engine (`store.ts`), domain types (`types.ts`), injected ports (`ports.ts`), TanStack Query options and cache helpers (`queries.ts`), mutation hooks (`mutations.ts`), `ReaderProvider.tsx`, and adapters (`adapters/httpRetrieval.ts`, `adapters/idbStorage.ts`, plus test fakes).
- `events/`: Source binding checks, conflict detection, and revision diffing (`sourceUpdates.ts`), `openajang:provenance-unstable` parsing (`provenanceExtension.ts`), native vs. bridged attribution (`sourceAttribution.ts`), display models and ICS export (`display.ts`), share formatting (`shareFormatting.ts`), view/scroll state machines, and event components.
- `feeds/`: Feed entry resolution state (`entryState.ts`), view state (`followingViewState.ts`), `FollowingPage.tsx`, `BrowseFeedsSheet.tsx`, and `SubscriptionsPage.tsx`.
- `import/`: URL lookup state (`addUrlState.ts`, `urlBarState.ts`), `UrlBar.tsx`, and `AddLinkSheet.tsx`.
- `settings/`: `SettingsPage.tsx` and backup/OPML notice state (`settingsNoticeState.ts`).

See [DESIGN.md](./DESIGN.md) for the visual system and [LICENSE](./LICENSE) for licensing terms.
