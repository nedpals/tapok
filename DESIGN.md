---
name: Tapok
description: Crisp Daylight Reader design system for the local-first OpenAjang event reader
colors:
  surface-ground: "#f5f3ed"
  surface-canvas: "#ffffff"
  surface-rail: "#efece4"
  surface-subtle: "#e7e3d9"
  surface-overlay: "#ffffff"
  border-line: "#e2ddd2"
  border-strong: "#cbc4b6"
  ink-primary: "#0d1b2a"
  ink-muted: "#4b5563"
  ink-subtle: "#555f6d"
  accent: "#0284c7"
  accent-hover: "#0369a1"
  accent-text: "#0369a1"
  accent-ink: "#ffffff"
  accent-soft: "#f0f9ff"
  accent-border: "#bae6fd"
  coral: "#d9482e"
  coral-deep: "#b83822"
  coral-soft: "#fef2ee"
  coral-border: "#f8cbbd"
  coral-ink: "#ffffff"
  coral-text: "#b83822"
  mango: "#d97706"
  mango-text: "#92400e"
  mango-soft: "#fef3c7"
  mango-border: "#fde68a"
  positive: "#047857"
  positive-text: "#047857"
  positive-soft: "#ecfdf5"
  positive-border: "#a7f3d0"
  warning: "#9a3412"
  warning-icon: "#b45309"
  warning-soft: "#fffbeb"
  warning-border: "#fde68a"
  danger: "#b91c1c"
  danger-hover: "#991b1b"
  danger-ink: "#ffffff"
  danger-soft: "#fef2f2"
  danger-border: "#fecaca"
  dark-surface-ground: "#141311"
  dark-surface-canvas: "#1c1a17"
  dark-surface-rail: "#100f0d"
  dark-surface-subtle: "#26231f"
  dark-border-line: "#312d27"
  dark-border-strong: "#443e36"
  dark-ink-primary: "#f4f1ea"
  dark-ink-muted: "#a8a296"
  dark-ink-subtle: "#8c867a"
  dark-accent: "#38bdf8"
  dark-accent-hover: "#7dd3fc"
  dark-accent-text: "#38bdf8"
  dark-accent-ink: "#082f49"
  dark-accent-soft: "#0c2638"
  dark-accent-border: "#1e4b6b"
  dark-coral: "#f06548"
  dark-coral-deep: "#d9482e"
  dark-coral-soft: "#2e1814"
  dark-coral-border: "#6e2d20"
  dark-coral-ink: "#1a0906"
  dark-coral-text: "#fda48f"
  dark-mango: "#fbbf24"
  dark-mango-text: "#fde68a"
  dark-mango-soft: "#2d200a"
  dark-mango-border: "#78480d"
  dark-positive: "#34d399"
  dark-positive-text: "#6ee7b7"
  dark-positive-soft: "#0d2a21"
  dark-positive-border: "#14533f"
  dark-warning: "#fbbf24"
  dark-warning-soft: "#2c1f09"
  dark-warning-border: "#78350f"
  dark-danger: "#f87171"
  dark-danger-hover: "#fca5a5"
  dark-danger-ink: "#1f0808"
  dark-danger-soft: "#2d1215"
  dark-danger-border: "#7f1d1d"
typography:
  title-hero:
    fontFamily: "Open Sans Variable, Open Sans, system-ui, -apple-system, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.025em"
  title-detail:
    fontFamily: "Open Sans Variable, Open Sans, system-ui, -apple-system, sans-serif"
    fontSize: "1.625rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.025em"
  title-empty:
    fontFamily: "Open Sans Variable, Open Sans, system-ui, -apple-system, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.025em"
  title-card:
    fontFamily: "Open Sans Variable, Open Sans, system-ui, -apple-system, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 700
    lineHeight: 1.24
    letterSpacing: "-0.02em"
  heading-section:
    fontFamily: "Open Sans Variable, Open Sans, system-ui, -apple-system, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.5
    letterSpacing: "-0.015em"
  body:
    fontFamily: "Open Sans Variable, Open Sans, system-ui, -apple-system, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.62
  ui-default:
    fontFamily: "Open Sans Variable, Open Sans, system-ui, -apple-system, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "Open Sans Variable, Open Sans, system-ui, -apple-system, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1.35
  mono:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.33
rounded:
  control: "6px"
  panel: "8px"
  card: "16px"
  dialog: "12px"
  pill: "9999px"
spacing:
  topbar: "56px"
  shell-max: "460px"
  shell-desktop-max: "960px"
  content-desktop-max: "760px"
  bottom-dock: "56px"
  prose-max: "65ch"
  touch-min: "44px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
  button-secondary:
    backgroundColor: "{colors.surface-canvas}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    height: "40px"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.danger-ink}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    height: "40px"
  input-default:
    backgroundColor: "{colors.surface-canvas}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.control}"
    padding: "8px 12px"
    height: "40px"
  dialog-popup:
    backgroundColor: "{colors.surface-overlay}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.dialog}"
    padding: "20px"
---

# Design System: Tapok

## Overview

**Creative North Star: "Neocities Tactile Joy x Modern Luma Clarity"**

Tapok pairs tactile Web 2.0 clay controls and a daylight palette with Modern Luma's open spacing, floating white cards, and 4-voice typographic scanning. It adapts automatically to `prefers-color-scheme: dark` with a **Warm Charcoal** dark mode (`#141311` ground, `#1c1a17` floating cards), with explicit `light`, `dark`, and `system` overrides applied on `:root`.

The palette separates Tapok from OpenAjang's own warm-paper, navy, and orange handbook theme, and from OpenAjang starter templates' serif paper styling. Side by side, Tapok reads as an independent third-party client.

Key characteristics:

- Responsive framed desktop stage (`460px` max width on mobile, `960px` framed stage on desktop at `md:` and up with centered `760px` inner content) with a warm sunlit page ground (`--surface-ground: #f5f3ed` light / `#141311` dark) inside the frame so crisp floating white `rounded-2xl` event cards (`.tapok-card`) stand out cleanly, framed on wider viewports by `--surface-rail` (`#efece4` / `#100f0d`).
- Tactile Web 2.0 clay-gradient controls (`tapok-clay-primary`, `tapok-clay-secondary`, `tapok-clay-danger`, `tapok-clay-dock`, and `tapok-clay-pill-active`) with top-lit vertical gradients, 1px bevel borders, top inner sheen, and physical pressed active states.
- Purposeful multi-color daylight palette: **Sky Blue** (`#0284c7` / `#0369a1` light, `#38bdf8` dark) for primary controls, links, `.tapok-hero-band`, and active tabs; **Coral-Vermilion** (`#d9482e` / `#b83822` light, `#f06548` dark) for Tapok's wall-calendar `DateTile` ribbon and `Today` markers; **Sunlit Mango** (`#d97706` / `#fef3c7` light, `#fbbf24` dark) for `Next up` and countdown accents; and **Fresh Emerald** (`#047857` / `#ecfdf5` light, `#34d399` dark) for `Free` pills, `Happening now`, and saved checkmarks.
- Sans-serif social-style source domain display on attendee cards (`Organizer · davaoopenweb.org`, stripping leading `www.`, rendered in regular `Open Sans` with zero `font-mono`); `ui-monospace` is reserved for technical provenance inside `Source & provenance` (`ProvenanceDisclosure`) and HTTP/proxy/backup diagnostics.
- Humanist sans-serif (`Open Sans Variable`) paired with `tabular-nums` for dates, times, countdowns, clocks, HTTP statuses, and ticket prices.
- Unstyled `@base-ui/react` primitives wrapped in `web/src/ui/` for keyboard navigation, focus management, portals, and ARIA roles.

## Colors

All color tokens live in `web/src/index.css` as CSS custom properties and are mapped into Tailwind v4 through `@theme inline`.

### Primary and complement

- Sky Blue (`accent`, `#0284c7` light / `#38bdf8` dark; `accent-text`, `#0369a1` light / `#38bdf8` dark): Primary clay-gradient buttons (`#0284c7` -> `#0369a1` light, `#38bdf8` -> `#0ea5e9` dark), Deep Sky hero bands (`.tapok-hero-band`, `#0369a1` -> `#075985` light, `#0c4a6e` -> `#082f49` dark), active bottom-dock and filter pills, unread change indicators, text links, caret color, selection tint, and focus outlines. Pairs with `accent-ink` (`#ffffff` light, `#082f49` dark).
- Coral-Vermilion complement (`coral`, `#d9482e` light / `#f06548` dark; `coral-deep`, `#b83822` light): Reserved for the wall-calendar `DateTile` top month ribbon (`.tapok-date-ribbon`, `#b83822` with `#ffffff` text in light mode for `5.79:1` contrast, `#f06548` with `#1a0906` text in dark mode for `6.13:1` contrast), kept visually distinct from semantic Warning (`#9a3412`) and Danger (`#b91c1c`).
- Accent Hover (`accent-hover`, `#0369a1` light / `#7dd3fc` dark): Hover state for links and controls.

### Neutral

- Canvas (`surface-canvas`, `#ffffff` light / `#1c1a17` dark): Primary reading pane, top bar, mobile bottom bar, and card interiors.
- Warm Chalk Rail (`surface-rail`, `#efece4` light / `#100f0d` dark): Outer desktop viewport framing the responsive stage (`460px` mobile, `960px` desktop with `760px` inner content), active `Following` composer band, icon squares, tag chips, and disclosure backing.
- Subtle (`surface-subtle`, `#e7e3d9` light / `#26231f` dark): Row hover backgrounds, muted date tiles, neutral count chips, and loading skeletons.
- Borders (`border-line`, `#e2ddd2` light / `#312d27` dark; `border-strong`, `#cbc4b6` light / `#443e36` dark): 1px structural dividers, control borders, and scrollbar thumbs.
- Deep Ink (`ink-primary`, `#0d1b2a` light / `#f4f1ea` dark; `ink-muted`, `#4b5563` light / `#a8a296` dark; `ink-subtle`, `#555f6d` light / `#8c867a` dark): Three text tiers for headings and body, secondary metadata, and quiet provenance captions.

### Semantic status

- Positive (`positive`, `#047857` light / `#34d399` dark; `positive-text`, `#047857` light / `#6ee7b7` dark): Ongoing ("Happening now") badges, `Source-linked` trust badges, saved checkmarks, and success toasts.
- Warning (`warning`, `#9a3412` text with `#b45309` icon light / `#fbbf24` dark): Postponed, rescheduled, stale, source conflict, `Unverified source`, offline link notices, and `404` unavailable banners. Light mode uses darker `#9a3412` text on `#fffbeb` for legibility while keeping `#b45309` for icons.
- Danger (`danger`, `#b91c1c` light / `#f87171` dark): Cancelled badges, `410 Gone` removal notices, destructive actions, form validation errors, and link-change warnings inside conflict panels.

### Contrast notes

All primary and muted text pairs on `surface-canvas`, `surface-ground`, and `surface-rail` meet WCAG AA (`>= 4.5:1`). In light mode: `#0d1b2a` on `#ffffff` is 17.4:1 (`15.7:1` on `#f5f3ed`), `#4b5563` on `#efece4` is 6.4:1 (`6.8:1` on `#f5f3ed`), `#555f6d` on `#efece4` is 5.5:1 (`6.5:1` on `#ffffff`), `#0369a1` on `#ffffff` is 5.9:1, `#ffffff` on `.tapok-hero-band` (`#0369a1` -> `#075985`) is 5.9:1 to 7.6:1, `#ffffff` on `.tapok-date-ribbon` (`#b83822`) is 5.8:1, `#047857` on `#ecfdf5` is 5.2:1, `#9a3412` on `#fffbeb` is 7.0:1, and `#b91c1c` on `#fef2f2` is 5.9:1. In dark mode: `#f4f1ea` on `#1c1a17` is 15.4:1 (`16.5:1` on `#141311`), `#a8a296` on `#1c1a17` is 6.8:1, `#8c867a` on `#1c1a17` is 4.8:1, `#38bdf8` on `#1c1a17` is 8.1:1, `#1a0906` on `.tapok-date-ribbon` (`#f06548`) is 6.1:1, `#082f49` on `#0ea5e9` is 5.0:1, `#6ee7b7` on `#0d2a21` is 10.1:1, `#fbbf24` on `#2c1f09` is 9.6:1, and `#f87171` on `#2d1215` is 6.3:1.

Use sky blue for interactive intent, active tabs/filters, unread state, and the top composer band. Keep event reading surfaces calm and neutral.

## Typography

- Primary Font: `Open Sans Variable`, self-hosted via `@fontsource-variable/open-sans` (fallbacks: `Open Sans`, `system-ui`, `-apple-system`, `sans-serif`).
- Monospace Font: `ui-monospace` (fallbacks: `SFMono-Regular`, `Menlo`, `Monaco`, `Consolas`, `monospace`).

Open Sans handles headings, body prose, buttons, labels, and navigation with open, friendly mobile-first proportions, including attendee-facing date stubs, clock times, and source domains paired with `.tabular`. System monospace is reserved for technical provenance and diagnostics (HTTP status codes, ETags, event IDs, and proxy/backup diagnostics).

### Hierarchy

- Hero title (700, `1.75rem`, line-height `1.2`, tracking `-0.025em`): Opening headline inside `Follow communities` / empty-state banners when needed; `Discover` keeps a compact Davao-first header so the first live event card stays above the fold on 390px mobile.
- Event page title (700, `1.625rem`, line-height `1.2`, tracking `-0.025em`): Event heading inside `EventPage`.
- Page heading (700, `1.5rem`, line-height `1.25`, tracking `-0.025em`): Active `Discover`, `My Events`, and `Settings and backup` titles.
- Section heading (600, `1rem`, line-height `1.5`, tracking `-0.015em`): Sheet titles, `Browse communities`, date group headers, `Next up`, `Upcoming`, `About this event`, and `Tickets and admission`.
- Event prose (400, `1rem`, line-height `1.62`, max-width `65ch` via `.tapok-prose`): Plain-text event descriptions and registration instructions.
- UI default (400/600, `0.9375rem` to `1rem`, line-height `1.45`): List titles (`1rem` semibold), buttons, notices, and form controls (`1rem` on mobile inputs to prevent iOS auto-zoom).
- Labels and badges (500/600, `0.75rem` to `0.875rem`, line-height `1.35`): Venue summaries, metadata keys, badges, quiet freshness footers, and monospace source hosts.

Apply `.tabular` (`font-variant-numeric: tabular-nums`) to date stubs, timestamps, unread counts, entry counts, HTTP status codes, and ticket prices so vertical alignment holds steady during updates. Display clock times consistently in 12-hour format (`6:00 PM`, `9:00 AM`) across cards, event pages, previews, share invites, and ticket windows.

Use sentence case for headings, notices, disclosure triggers, and action labels. Avoid decorative uppercase eyebrows above headings.

## Layout

Tapok uses a centered framed stage (`max-w-[460px]` on mobile, `md:max-w-[960px]` on desktop with centered `md:max-w-[760px]` inner content and full-bleed sticky headers, hairlines, top ribbon, and ambient glow) with five routes: `Discover` (`/`), `My Events` (`/saved`), `Event Page` (`/event`), `Subscriptions` (`/subscriptions`), and `Settings` (`/settings`). Legacy `/feeds` redirects cleanly to `/`.

### Top bar and tactile bottom thumb dock

- Unified sticky top bar (`56px` / `h-14`, `bg-canvas/90 backdrop-blur-md border-b border-line`) crowned by a `2px` multi-color Neocities hairline (`.tapok-header-ribbon` across `--accent`, `--coral`, and `--mango`). On `/` and `/saved`, `AppShell` displays the `size-7` (`28px`) `TapokMark` + `17px` extrabold `Tapok` wordmark on the left, with an `Offline` badge (`size-3.5` icon, when disconnected) and uniform `size-9` (`size-10` coarse) circular `tapok-clay-secondary` action controls on the right: mobile shows `+` (`Add link`), `Refresh all`, and `Settings`, while desktop (`md:` and up) pairs inline `Discover | My Events` navigation with a secondary `+ Add link` pill beside `Refresh all` and `Settings`. Sub-pages (`/event`, `/subscriptions`, `/settings`) render matching `h-14` sticky back bars with tactile rounded-full `tapok-clay-secondary` back pills (`ChevronLeft` `size-[18px]`), matching `Refresh` pill, and circular `size-9` action triggers (`size-5` icons).
- On mobile, a centered floating bottom thumb dock sits on `/` and `/saved` (`max-w-[300px]` centered) over a subtle bottom fade scrim so scrolled cards soften cleanly underneath: a recessed `tapok-clay-dock` two-tab pill switcher (`Discover` on the left, `My Events` on the right with unread update count) backed by a smooth GPU-composited sliding `.tapok-clay-pill-active` indicator (`translate-x-0` / `translate-x-full`, `240ms var(--ease-out-expo)`, active label in `--clay-pill-active-ink`). On desktop (`md:` and up), navigation moves into the top bar and the bottom dock is omitted.
- Sheets (`AddLinkSheet`, `BrowseFeedsSheet`, `EventPreviewSheet`, `ShareEventSheet`) open as bottom-anchored swipe-down drawers on mobile and centered modal overlays on desktop (`md:` and up).

### Discover (`/`, primary home) and Subscriptions (`/subscriptions`)

- `Discover` (`/`) opens with a compact Davao-first header so the first live event card is visible above the fold on 390px mobile, paired with an `All Davao | Following` segmented switcher, a `Browse` sheet trigger, a `Manage` link to `/subscriptions` shown only in `Following` when 1+ feeds are followed, and a single horizontally scrollable quick-filter strip (`This week`, `Free`, `Online`, community filter dropdown, and dismissible `#<tag>` chips).
- `All Davao` renders upcoming events from Tapok's stateless `GET /api/discover` endpoint (aggregating the configured `DirectoryManifestV1` feeds, falling back to built-in `/demo` feeds locally) immediately on the first visit with zero central database and zero required setup.
- Switching to `Following` with `0` followed feeds renders a `Follow communities` view with a 1-tap `Follow all Davao communities` starter pack button, individual floating white directory cards labeled honestly as native or bridged (via `sourceAttribution`, never "Verified" or "Official" badges), tag filter pills, and an `Add any link` shortcut opening `AddLinkSheet`.
- When 1+ feeds are followed in `Following`, compact top chrome keeps events above the fold: a hairline underline `Upcoming | Past (N)` `SectionJumpNav` control (shown whenever past/cancelled items exist) that scrolls to the matching section and follows scroll position as the active target, and the shared filter strip. The jump control and filter strip sit in a sticky tray below the `56px` top bar with a soft card shadow once stuck; section scroll margins measure the tray height so jumps clear it.
- Dedicated `/subscriptions` page (`SubscriptionsPage.tsx`): unified `h-14` sticky header (`Discover` back pill, `Refresh all`, `+ Add link`), tabular summary counts, `Browse communities` and `OPML backup` shortcuts, floating `.tapok-card` subscription cards with role badges, sans-serif domains, event counts, last checked timestamps, inline error notices, and balanced `Refresh` / `Open site` / `Unfollow` (with `Undo` toast) actions, plus `@/ui/StateCard` when empty.
- Tapping any event card on `Discover` (`/`) or `My Events` (`/saved`) opens `EventPreviewSheet` (`@base-ui/react/drawer` with swipe-down dismissal and bottom-edge `translate-y-full` slide physics) over the mounted list using TanStack Router native route masking (`mask: { to: '/event', search: ..., unmaskOnReload: true }`): the browser URL updates to `/event?...`, closing returns to the list with scroll preserved, reloading opens the full `/event` page, and tapping `Full details` in the sticky footer expands directly to the unmasked `/event` route.
- Events group under open two-tone Luma date headers (`Today` in Coral + date, `Mar 18` + `Thursday`, `Postponed`) directly on `bg-ground`, rendered as balanced floating `.tapok-card` items: a 2-column upper body (`17px` bold title, time-only lead + Emerald `Free` chip, location icon + summary, optional `Also in ...` line on the left; exact `80x80` `1:1` `rounded-xl` cover photo or matching `DateTile size="card"` with weekday on the right) over a full-width footer row (quiet, plain-language native vs. bridged source attribution from `sourceAttribution` paired with `Organizer · domain` in regular `Open Sans` on the left, compact tactile `Save` / `Saved` pill aligned flush on the right). Built-in sample events and feeds carry an explicit `Demo` mango badge (`Badge tone="mango"`). When legacy demo data remains saved alongside live content or a configured directory, `Following`, `My Events`, and `/subscriptions` display a dismissible warning `Notice` with a one-click `Remove demo data` action.
- `Upcoming` and `Past` render continuously in one scroll. When no upcoming events remain while past events exist, a `@/ui/StateCard` banner sits above the Past section: unfiltered calendars lead with primary `Browse communities` and secondary `View past events`, while filtered views lead with primary `Clear filters` and secondary `View past events`. Past listing cards stay newest-first, load in batches of `20` via an infinite-scroll sentinel, show compact date (including the year for non-current years) and time (`showDate`), keep full-color covers and Coral date tiles with crisp titles plus an `Ended` badge (reserving muted date tiles and strikethrough for cancelled, postponed, and removed items), and omit the `Save` pill when unsaved while still showing `Saved` for already saved copies. `This week` filters only Upcoming while `All sites`, `Free`, `Online`, and `#tag` apply across the timeline. Scroll state (stuck controls + active jump target) is derived via `deriveTimelineScrollState` (`timelineScrollState.ts`), view states via `FollowingViewMachine` (`followingViewState.ts`), and both are rendered with `@/ui/StateCard` for empty and feed-error states.
- While initial snapshot data loads, Following, My Events, Subscriptions, Event Page, and Event Sheet render layout-shaped `Skeleton` compositions inside `role="status" aria-live="polite" aria-busy="true"` containers with screen-reader labels; community directory lists show skeleton cards instead of a false empty state, and a live status strip reports background feed refresh checks.

### My Events (`/saved`)

- Empty state renders `@/ui/StateCard` (`titleAs="h1"`, warm tinted `CalendarDays` icon tile, heading `Your saved schedule starts here`, calm offline-value sentence, and sibling tactile `Discover events` primary and `Add a link` secondary actions).
- Saved events mirror Following's continuous timeline: `UpdatesStrip` (when unread changes or conflicts exist) sits above a sticky `SectionJumpNav` `Upcoming | Past (N)` jump tray whenever past/cancelled saved events exist. The Upcoming section shows `Next up` (`NextUpBlock`: Sunlit Mango countdown kicker, uniform `80x80` `1:1` photo or `DateTile size="card"`, `Organizer · domain` meta, stretched `Register` / `Directions` buttons), `Happening now`, `Upcoming`, and `Postponed` sections built from floating `ListingRow` cards (`layout="agenda"`); when no upcoming saved events remain, a friendly `StateCard` banner offers `View past events`. The Past section follows directly below, newest-first, loading batches of `20` via an infinite-scroll sentinel and skeleton placeholder. Both pages share `deriveTimelineScrollState`, `useTimelineScrollState`, and `SectionJumpNav`.

### Event Page (`/event`), Event Sheet & Settings (`/settings`)

- Both `/event` and `/settings` render as dedicated pages inside the responsive framed stage (`460px` on mobile, `960px` on desktop with centered `760px` inner content) on `bg-ground` with unified `56px` (`h-14`) sticky back bars (`SubpageHeader`) crowned by `.tapok-header-ribbon` (`MoreVertical` at `size-5 strokeWidth={2.25}` inside `size-9` circle) and an accessible `Skip to main content` link in `AppShell`.
- `EventPage` and `EventSheetContent` share `EventCoverHero` (a consistent Luma `1:1` square hero frame at `280px` mobile / `260px` desktop / `180px` sheet: square-ish posters with aspect ratio `0.8` to `1.25` fill with `object-cover`, while non-square banners and vertical flyers use `object-contain` over a softly blurred full-bleed backdrop inside the same `1:1` square frame so poster text stays uncropped; absent or failed images use the `1:1` geometric placeholder), `EventScheduleCard` (`When & Where` in full/compact detail), `EventSaveControls` (`Save event` button and square Save/Unsave bookmark toggle), a **diffused top ambient light wash** (`.tapok-ambient-glow`, sampling dominant image color via `fast-average-color` on a CORS-safe detached image with graceful Tapok-palette fallback), and `deriveEventViewState` (`eventViewState.ts`, rendering `@/ui/StateCard` on error/missing states).
- On desktop (`md:` and up), `/event` uses a Luma-style 2-column hero (`md:grid-cols-[260px_minmax(0,1fr)]`, mirrored in `EventPageSkeleton`): urgent notices stay full-width above the hero, the `260px` poster sits on the left, and the right column holds the status badge, title, `Hosted by`, summary, `When & Where` `.tapok-card` (with a square `56x56` `DateTile size="md"`), inline primary CTA (`Save event` or `Register` + `BookmarkCheck` Unsave toggle, replacing the mobile fixed bottom bar with zero duplicate controls), and the stretched utility row (`Calendar`, `Share`, `Website`). On mobile, the single-column order and fixed bottom CTA bar remain in place for active events. Concluded events render an `Ended` badge, promote `Visit organizer` (falling back to `View original page`) beside a quiet bookmark toggle, hide `Calendar (.ics)`, and omit the sticky mobile bottom CTA bar. Below the hero on both viewports, `About this event`, upgraded `Tickets and admission` (bold sans-serif `.tabular` pricing, `Free` in Fresh Emerald, dimmed `Sold out`/`Unavailable` tiers, tactile `Get ticket` pills suppressed when unavailable/cancelled/past), a dedicated Luma-style `Hosted by` card (`buildHostProfiles`: deterministic monogram circles, primary organizer + co-organizers, tactile `mailto:`/`tel:` contact pills, and distinct `Published by` footer), and a separate compact `Details & tags` card (`Series`, `Also listed on`, `#tags`) flow above quiet native vs. bridged source attribution (`sourceAttribution`) and `Source & provenance`.
- Tapping `Share` in the `/event` sticky header or utility row (or the framed circular `Share` button in `EventPreviewSheet`) opens the compact `ShareEventSheet` (`@base-ui/react/drawer`, bottom-anchored on mobile and centered modal overlay on desktop), with one event mini-card (thumbnail or mini Coral date square, 1-line title, 12-hour date/venue, clean host domain with no raw percent-encoded URLs), copy direct `/event?url=...` link, copy plain-text Messenger invite, a collapsed `Preview chat invite` disclosure, and a centered `Send to` row of uniform `44x44px` circular icon-only `tapok-clay-secondary` buttons (Facebook, WhatsApp, X, device share when supported, and copy original page link switching to an emerald `Check` icon for 2 seconds when copied), each with `aria-label` and `title` tooltips. Shared `/event?url=...` URLs receive escaped server-side Open Graph and Twitter meta tags from `server/app.ts` so Messenger link previews show event titles, dates, venues, and posters.
- Saved events include an `Unsave event` option in the overflow menu AND a tactile `BookmarkCheck` `Unsave event` icon button right beside `Register` on `/event`, with an immediate `Undo` toast. Event Sheets keep all primary actions in a single sticky footer: listed/saved previews (`variant="preview"`) lead with primary `Full details` + a square Save/Unsave bookmark toggle, while pasted URL previews (`variant="inspect"` inside `AddLinkSheet`) lead with primary `Save event` + secondary `Full details` and transition to `Full details` + `Unsave event` once saved. No top-left expand pill sits above the cover hero, and redundant `Calendar`/`Share` buttons stay on `/event`.
- `AddLinkSheet` runs on an explicit discriminated-union state machine (`inspectorMachine.ts`: `input` -> `inspecting` -> `event_preview` | `feed_preview` | `unsupported` | `error`), reusing `LinkInputForm` for link entry, `EventSheetContent` for event previews, `FeedSummary` + `ListingRow` entry rows for feed details and clickable Atom event entries (with `Back to feed` drill-in) + sticky `Follow` CTA for feed previews, and rendering `@/ui/StateCard` for unsupported/error recovery.
- `SettingsPage` provides a tactile `System` / `Light` / `Dark` clay theme selector, Merge/Replace local JSON backup export/import, OPML 2.0 feed export/import, custom retrieval proxy URL, and `About and service continuity`.

### Spacing rhythm

Controls and compact banners use `8px` to `14px` internal padding. List items use `12px` vertical padding (`py-3`) with a `56px` minimum height (`min-h-14`). Touch targets expand to at least `44px` (`min-h-11`) on coarse pointers via `[@media(pointer:coarse)]:min-h-11`.

## Elevation and depth

Tapok is flat at rest. Lists, `Next up` blocks, `When and where` panels, notices, and disclosures use `1px` `border-line` borders with no drop shadow. Shadows appear only on floating layers:

- Overlay shadow (`--shadow-overlay`): `0 12px 32px rgb(17 20 24 / 0.14), 0 2px 6px rgb(17 20 24 / 0.08)` in light mode (`0 16px 40px rgb(0 0 0 / 0.5), 0 2px 8px rgb(0 0 0 / 0.35)` in dark mode). Used on the floating bottom thumb dock, `Sheet` popups, `Dialog` popups, and `Menu` popups.
- Toast shadow (`--shadow-toast`): `0 8px 24px rgb(17 20 24 / 0.12), 0 1px 3px rgb(17 20 24 / 0.08)` in light mode (`0 10px 28px rgb(0 0 0 / 0.45), 0 1px 4px rgb(0 0 0 / 0.3)` in dark mode). Used on `Toast` notifications.
- Backdrop (`--backdrop`): `rgb(17 20 24 / 0.36)` light / `rgb(0 0 0 / 0.6)` dark behind bottom sheets and modal dialogs.

Declare elevation once: `1px` hairline borders on resting surfaces, shadows strictly on floating layers.

## Motion and shapes

Border radii scale up slightly with container size:

- Controls (`--radius-control`, `6px`): Buttons, inputs, date tiles, menu items, and inline accent links.
- Panels (`--radius-panel`, `8px`): Notices, `When and where` inner blocks, conflict panels, and toast cards.
- Cards (`.tapok-card`, `16px`; `--radius-card` is `12px` in `web/src/index.css`): Floating `.tapok-card` event cards, empty-state cards, and `/event` hero covers.
- Dialogs and sheets (`--radius-dialog`, `12px` / `16px` top corners on `Sheet`): `AddLinkSheet`, `BrowseFeedsSheet`, `EventPreviewSheet`, and `ShareEventSheet`.
- Pills (`9999px`): Bottom thumb dock, site filter pills, status `Badge` chips, and numeric count badges.

All interactive elements share a crisp 2px `--accent` focus-visible outline with a 2px offset (inset `-2px` inside full-width scrollable rows so outlines never clip).

### Purposeful motion discipline (zero animation libraries)

Tapok uses pure CSS custom properties (`index.css`) paired with progressive native View Transitions in TanStack Router (`defaultViewTransition` guarded by `document.startViewTransition` feature detection):

- Easing and asymmetric timing tokens: `--ease-out-expo: cubic-bezier(0.16, 1, 0.3, 1)` for entrances and `--ease-in-exit: cubic-bezier(0.4, 0, 1, 1)` for faster exits (`--dur-press: 110ms`, `--dur-fast: 160ms`, `--dur-normal: 220ms`, `--dur-sheet-in: 280ms`, `--dur-sheet-out: 180ms`). Sheets enter at `280ms` and exit at `180ms`; dialogs enter at `220ms` and exit at `150ms`; disclosures animate `--collapsible-panel-height` at `220ms` in / `160ms` out; toasts arrive at `220ms` and exit at `140ms`.
- Route View Transitions: `:active-view-transition-type(tab-switch)` runs a crisp `180ms` crossfade between `/` and `/saved`; `drill-in` runs a `240ms` `16px` slide + fade into `/event` or `/settings`; `drill-back` exits faster at `180ms`.
- Micro-feedback: `.tapok-card-interactive` gives subtle border/shadow hover lift and tactile press; `.tapok-bookmark-pop` plays a crisp `220ms` confirmation pop on newly saved events; `.tapok-list-enter` applies a capped `28ms`-step entrance stagger (max 6 items = `168ms`); `.tapok-live-dot` adds a quiet pulse on `Happening now` badges only.
- Reduced motion (`prefers-reduced-motion: reduce`): Instead of collapsing every transition to `0.01ms` (which erases state confirmation), reduced-motion disables spatial transforms, bookmark pop, list stagger, live pulse, and View Transition slides (`none`), converting route changes into a pure `120ms` opacity crossfade while keeping gentle `120ms` color and opacity feedback intact.

## Components

All reusable primitives live in `web/src/ui/`. Interactive primitives wrap `@base-ui/react`:

| Component | Backing primitive | Variants and states |
| --- | --- | --- |
| `Button` / `ButtonLink` | `@base-ui/react/button` | `primary`, `secondary`, `ghost`, `danger`, `positive`; sizes `xs`, `sm`, `md`, `icon`; `default` / `pill` shapes; `loading` spinner with `aria-busy`, disabled opacity `0.5`, focus-visible ring. |
| `Dialog` | `@base-ui/react/dialog` | Backdrop + centered viewport + popup with close button, enter/exit opacity and `scale(0.98)` transitions, header/title/description/footer slots. |
| `Sheet` | `@base-ui/react/drawer` | Bottom-anchored swipe-down drawer on mobile (`460px` max) and centered modal overlay on desktop (`500px` max, `md:` and up) with drag-handle cue on mobile, `size-5` close button, safe-area padding, `SheetFooter` sticky action tray, and full-travel `translate-y-full` slide physics (`AddLinkSheet`, `BrowseFeedsSheet`, `EventPreviewSheet`, `ShareEventSheet`). |
| `BackPill` / `SubpageHeader` / `OfflineBadge` | Styled controls | Shared sticky sub-page header with back pill, optional action cluster, and offline warning badge. |
| `FilterPill` | Styled `<button>` | Pill toggle with `aria-pressed`, active clay pill state, and inactive secondary clay state (`Following`, `BrowseFeedsSheet`). |
| `Skeleton` | Styled `<div>` | `animate-pulse motion-reduce:animate-none` loading placeholder using subtle surface token. |
| `Disclosure` | `@base-ui/react/collapsible` | Rotating chevron trigger + animated panel height/opacity; used for `Source & provenance`. |
| `Input` / `TextField` | `@base-ui/react/field`, `input` | Accessible label, optional description, invalid border and `Field.Error` slot, hover border shift, focus-visible ring, disabled muted fill. |
| `Menu` | `@base-ui/react/menu` | Positioned floating popup with `default` and `danger` items, `LinkItem`, group labels, and hairlines. |
| `Tabs` / `SegmentedTabs` | `@base-ui/react/tabs` | Recessed clay tray with GPU-composited sliding `Tabs.Indicator` (`.tapok-clay-pill-active`) across uneven tab widths, used for `System | Light | Dark` and `Merge | Replace`; Following and My Events use shared `SectionJumpNav` jump buttons with scroll-position tracking. |
| `Toast` | `@base-ui/react/toast` | Top-anchored on mobile (clearing the bottom thumb dock) and bottom-right on desktop, tones `default`, `success`, `warning`, `error`, dismiss button, `4.5s` timeout. |
| `Badge` | Styled `<span>` | Tones `neutral`, `accent`, `positive`, `warning`, `danger`, `coral`, `mango`; optional leading `6px` status dot. |
| `Notice` | Styled `<div>` | `role="status"` (or `role="alert"` for `danger`), matching tone icon, optional title and action buttons. |
| `StateCard` | Styled `<div>` | Luma-style empty & error state card (`card`, `subtle`, `plain` surfaces; `neutral`, `accent`, `mango`, `warning`, `danger` icon tile tones; title, optional description, primary/secondary actions). |

### Signature app patterns

- Next up block (`NextUpBlock.tsx`): Flat `1px` bordered callout for your soonest ongoing or upcoming event, showing status badge, calendar-day countdown (`Today`, `Tomorrow`, `In N days`), title, formatted when/where, quiet sync line (`host · Checked ...`), and direct registration link when active.
- Listing row (`ListingRow.tsx`): Shared event row (`layout="timeline"` for `Discover` / `Following`, `layout="agenda"` for `My Events`) pairing a compact tabular date tile/cover (`EventThumbnail`) with a 2-line title, venue summary, status badges, quiet native vs. bridged source attribution (`sourceAttribution`), and footer meta; also renders compact `variant="entry"` rows for `AddLinkSheet` feed previews.
- Add link sheet (`AddLinkSheet.tsx`): Accessible from the top-bar secondary `+ Add link` pill on desktop, the top-bar `+` icon button on mobile, and the `Add any link` shortcut inside `Follow communities`. Includes a one-tap `Paste` button; event links open `/event` preview directly, while feed links confirm inline with `Follow`.
- Share event sheet (`ShareEventSheet.tsx`): Compact sheet opened from `Share` on `/event` or `EventPreviewSheet`, with one mini preview card (safe thumbnail or Coral date square, title, 12-hour date and venue, clean host domain), `Copy direct link`, `Copy invite for Messenger`, a collapsed `Preview chat invite` disclosure, and a centered `Send to` row of `44x44px` circular icon-only clay buttons (Facebook, WhatsApp, X, device share when supported, and copy original page link when distinct and safe, each with `aria-label` and `title` tooltips).
- Filter strip and announcement list (`Discover` / `Following`, `/subscriptions`): Segmented `All Davao | Following` switcher and horizontal filter pills (`This week`, `Free`, `Online`, community filter, `#tag`) over a single chronological list with sibling `Save` / `Saved` buttons on upcoming cards (unsaved past cards omit `Save`); site refresh and unfollow actions live on `/subscriptions`.
- Conflict panel (`ConflictPanel.tsx`): Warning-tinted comparison of the current source and competing candidate, marking changed registration or ticket URLs in danger tint, paired with explicit `Keep current source` and `Switch to new source` actions.
- Updates strip (`UpdatesStrip.tsx`): Dismissible warning-tinted summary shown at the top of `My Events` whenever unread revisions or conflicts exist.
- Provenance disclosure (`ProvenanceDisclosure.tsx`): Collapsed by default beneath the quiet two-clock freshness footer. Expands to show trust label (`Source-linked` or `Unverified source`), document URL, declared event URL, discovery feed, effective event ID, HTTP status, validators, redirect chain, validation warnings, source switch history, and local revision log.

## Do's and don'ts

### Do

- Do keep reading surfaces neutral (`surface-canvas`, `surface-rail`) and reserve sky blue and tactile clay gradients for interactive controls, active pills, links, focus rings, unread state, and the top composer band.
- Do render every event text field (`title`, `summary`, `description`, `status_note`, `instructions`, ticket descriptions) as escaped plain text split on `\n\n` inside `.tapok-prose`.
- Do keep the three clocks visually separate: organizer `updated_at`, Tapok check time, and feed entry `updated`.
- Do keep `410 Gone` removal notices distinct from `Cancelled` banners, and suppress primary registration buttons on cancelled, postponed, completed, and past events.
- Do maintain at least `44px` touch targets on coarse pointers and visible `:focus-visible` outlines on every interactive control.
- Do test both light and dark modes when adding or editing semantic notices and badges.

### Don't

- Don't adopt OpenAjang's warm-paper, navy, or orange handbook palette, or serif display headings; Tapok must read independently beside OpenAjang.
- Don't claim "Verified event" or "Official" on a badge, claim live seat availability, or label mixed-pricing events "Free".
- Don't clutter rows with avatars or fake image placeholders; render uniform `80x80` (`1:1`) thumbnails on listing cards only when `event.image.url` is actually present (falling back to the exact `80x80` Coral `DateTile size="card"` otherwise), and keep `EventCoverHero` in its consistent `1:1` square hero frame while fitting non-square banners and vertical flyers with `object-contain` over a softly blurred backdrop inside the square instead of cropping poster text.
- Don't use wallet or ticket-pass jargon ("pass", "passbook", "stub"); Tapok tracks public event announcements and links out to organizers.
- Don't invent placeholder venue names like "TBA" or clock times like `00:00` for date-only events.
