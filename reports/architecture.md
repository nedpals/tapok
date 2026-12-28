# Tapok architecture

This guide is for contributors tracing an event from its publisher to Discover, Following, or My Events. See the [README](../README.md) for setup and hosting and [DESIGN.md](../DESIGN.md) for interface conventions.

## Runtime and data ownership

```mermaid
flowchart LR
    Browser["React PWA"] --> Reader["Reader Engine"]
    Reader --> IDB[("IndexedDB")]
    Reader --> Proxy["Hono /api"]
    Proxy --> Publisher["OpenAjang document or Atom feed"]
    Proxy --> Directory["Community directory manifest"]
    Browser --> Directory
```

The browser owns saved events, feed subscriptions, reader settings, and revision history. The Node server retrieves public event documents and feeds, aggregates directory results in memory, and serves the built PWA. Its caches can be rebuilt from publisher data after a restart.

The [Reader Engine](../web/src/features/reader/store.ts) owns local writes, conditional refresh, source continuity, and backup import and export. [Reader ports](../web/src/features/reader/ports.ts) let tests exercise that behavior through the same interface as production. The [browser entry point](../web/src/main.tsx) wires the HTTP retrieval and IndexedDB adapters. Store and UI integration tests use fake retrieval and in-memory storage. [ReaderProvider](../web/src/features/reader/ReaderProvider.tsx) publishes engine snapshots to React Query and triggers throttled stale-data refresh on reconnect, focus, and return to a visible tab.

## How events reach each view

| View | Source of data |
| --- | --- |
| All Davao | The server reads the configured community directory, retrieves its feeds, and returns resolved events with feed status through `GET /api/discover`. The [discovery module](../server/discover.ts) caches aggregate results in memory, and the [browser query](../web/src/features/reader/queries.ts) caches the last response locally. |
| Browse communities | The browser loads the manifest configured by `VITE_DIRECTORY_URL` and retains a local copy. The [directory loader](../web/src/lib/suggestedFeeds.ts) uses built-in suggestions when no directory URL is configured. |
| Following | The [reader](../web/src/features/reader/store.ts) persists subscribed feeds and their resolved entries, and [FollowingPage](../web/src/features/feeds/components/FollowingPage.tsx) builds the timeline from them. |
| My Events | The reader persists saved records keyed by the effective OpenAjang event ID. The UI reads those records from the local snapshot. |

Both All Davao and Following use [shared deduplication](../shared/dedup.ts). It groups exact event IDs and transitively reconciles explicit HTTP(S) `same_as` links against other `same_as` links, declared URLs, and URL-shaped event IDs. A match requires an ID or protocol link, so co-hosted events with similar titles, times, or venues can remain separate. Each view supplies its own tie-breaker. Publisher entries take precedence over community, directory, and converter entries. Distinct titles from other matching feeds remain available as attribution.

## Saved event continuity

- A saved record keeps the document URL and validators in its source binding, any discovery feed in feed provenance, and refresh timestamps and outcomes in refresh state. The publisher’s `updated_at` and the reader’s last successful check describe different timelines. [Reader record types](../web/src/features/reader/types.ts)
- Refresh sends the saved validators to the retrieval adapter. A `304` advances the check time and keeps the saved event content. A compatible update can add a revision. A conflicting event ID or source origin can quarantine a candidate for an explicit keep-or-switch decision. [Reader Engine](../web/src/features/reader/store.ts)
- A `404` can trigger rediscovery through a retained HTML event URL. On a `410`, the reader keeps the saved copy and marks its source removed. Ended status is derived from the event schedule and drives archival presentation independently of retrieval availability. [Reader Engine](../web/src/features/reader/store.ts) · [Event display](../web/src/features/events/display.ts)

## HTTP interface

The [Hono routes](../server/app.ts) use the [shared request and response contracts](../shared/contracts.ts). The [retrieval module](../server/retrieval.ts) uses the OpenAjang resolver and feed libraries to follow document discovery links, handle conditional retrieval, and hydrate feed entries.

| Route | Purpose |
| --- | --- |
| `GET /api/health` | Readiness response for the Node process. |
| `GET /api/discover` | Directory events and per-feed status. `?refresh=1` requests a fresh aggregation. |
| `POST /api/inspect` | Inspects a pasted `url` and returns an event, feed, or typed retrieval outcome. |
| `POST /api/refresh` | Checks a `documentUrl` with optional validators and returns a typed outcome. |
| `POST /api/feed` | Fetches an Atom feed by `url` with optional validators and entry hydration options. |
| `GET /event?url=…` | Serves the SPA with Open Graph and Twitter metadata when the event resolves. [Metadata builder](../server/ogMeta.ts) |
| `GET /demo/*` | Serves fixture feeds, pages, documents, and posters for local testing. [Demo publisher](../server/demo.ts) |

The server discovery module uses the built-in directory when its manifest URL is unset. On a remote manifest failure it can reuse a previous result or fall back to the built-in directory on a cold start. [Demo detection](../shared/demo.ts) identifies fixtures in directory and browser records so the UI can label them and the reader can remove demo data from local storage.

## Where to verify changes

- Reader refresh, persistence, and source continuity → [store.test.ts](../web/src/features/reader/store.test.ts)
- Proxy retrieval and directory aggregation → [retrieval.test.ts](../server/retrieval.test.ts) and [discover.test.ts](../server/discover.test.ts)
- Canonical identity and cross-links → [dedup.test.ts](../shared/dedup.test.ts)
- Routes, listing behavior, and event screens → [app.test.tsx](../web/src/app/app.test.tsx)
