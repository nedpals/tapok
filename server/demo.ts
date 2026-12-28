import { createHash } from 'node:crypto';
import { Hono } from 'hono';
import { MEDIA_TYPE } from '@openajang/core';
import type { OpenAjangEvent } from '@openajang/core';
import { renderAtomFeed } from '@openajang/feeds/pure';

const DEMO_FEED_UPDATED = '2027-02-01T08:00:00Z';
const DEMO_LAST_MODIFIED = 'Mon, 01 Feb 2027 08:00:00 GMT';
const INDIE_MAKERS_FEED_UPDATED = '2027-02-10T06:00:00Z';
const INDIE_MAKERS_LAST_MODIFIED = 'Wed, 10 Feb 2027 06:00:00 GMT';

interface DemoEventDefinition {
  slug: string;
  published: string;
  updated: string;
  summary: string;
  feedPath: string;
  feedTitle: string;
  lastModified: string;
  build: (origin: string) => OpenAjangEvent;
}

interface DemoFeedDefinition {
  routePath: string;
  publicPath: string;
  title: string;
  authorName: string;
  updated: string;
  lastModified: string;
  events: readonly DemoEventDefinition[];
}

export const DEMO_EVENT_DEFINITIONS: readonly DemoEventDefinition[] = [
  {
    slug: 'davao-build-night-2027',
    published: '2027-01-10T04:00:00Z',
    updated: '2027-02-01T08:00:00Z',
    summary:
      'Mar 18, 2027 (6:00 PM Asia/Manila) · In person at Davao Co-working Space, Davao City · Open registration (free community and paid workshop tickets).',
    feedPath: '/demo/events.atom',
    feedTitle: 'Davao Open Web Demo Events',
    lastModified: DEMO_LAST_MODIFIED,
    build: (origin) => ({
      openajang: '0.1',
      type: 'event',
      id: 'urn:openajang:demo:davao-build-night-2027',
      url: `${origin}/demo/events/davao-build-night-2027/`,
      title: 'Davao Build Night 2027',
      summary: 'Monthly evening meetup for builders, designers, and open-web tinkerers in Davao City.',
      description:
        'Bring a project you are working on or join a table to learn something new.\n\nLightning demos start at 7:00 PM, followed by open pairing and Q&A until 9:00 PM.',
      language: 'en',
      status: 'scheduled',
      starts_at: '2027-03-18T18:00:00+08:00',
      ends_at: '2027-03-18T21:00:00+08:00',
      time_zone: 'Asia/Manila',
      image: {
        url: `${origin}/demo/posters/davao-build-night-2027.svg`,
        alt: 'Geometric poster for Davao Build Night 2027 showing sky blue architectural bars and a coral beacon on a deep ink ground.',
        width: 720,
        height: 720
      },
      series: {
        id: 'urn:openajang:demo:series:davao-build-night',
        title: 'Davao Build Night',
        url: `${origin}/demo/events.atom`
      },
      same_as: ['https://lu.ma/example-davao-build-night'],
      location: {
        type: 'physical',
        physical: {
          status: 'confirmed',
          name: 'Davao Co-working Space',
          url: 'https://coworking.example.org/davao',
          address: {
            street: '42 J.P. Laurel Ave',
            locality: 'Davao City',
            region: 'Davao del Sur',
            postal_code: '8000',
            country: 'PH'
          },
          instructions: 'Take the elevator to the 4th floor and check in at the front desk.'
        }
      },
      organizer: {
        name: 'Davao Open Web',
        url: `${origin}/demo/events.atom`,
        email: 'hello@davaoopenweb.example.org'
      },
      registration: {
        required: true,
        status: 'open',
        opens_at: '2027-02-15T09:00:00+08:00',
        closes_at: '2027-03-18T17:00:00+08:00',
        url: `${origin}/demo/events/davao-build-night-2027/?register=1`,
        instructions: 'Seats are limited to 60 attendees.'
      },
      tickets: [
        {
          id: 'community',
          name: 'Community Pass',
          description: 'General entry to lightning talks and open build tables.',
          price: { amount: '0.00', currency: 'PHP' },
          availability: 'available'
        },
        {
          id: 'workshop',
          name: 'Hands-on Workshop Seat',
          description: 'Reserved bench with power strip and printed workbook.',
          price: { amount: '350.00', currency: 'PHP' },
          availability: 'limited',
          sales_end: '2027-03-17T23:59:00+08:00'
        }
      ],
      tags: ['meetup', 'open-web', 'davao'],
      updated_at: '2027-02-01T08:00:00Z'
    })
  },
  {
    slug: 'mindanao-open-web-2027',
    published: '2027-01-14T02:00:00Z',
    updated: '2027-01-25T10:30:00Z',
    summary:
      'Jun 12 to 13, 2027 (exact hours not published) · Venue to be announced, Davao City, PH · Open registration.',
    feedPath: '/demo/events.atom',
    feedTitle: 'Davao Open Web Demo Events',
    lastModified: DEMO_LAST_MODIFIED,
    build: (origin) => ({
      openajang: '0.1',
      type: 'event',
      id: 'urn:openajang:demo:mindanao-open-web-2027',
      url: `${origin}/demo/events/mindanao-open-web-2027/`,
      title: 'Mindanao Open Web Gathering 2027',
      summary: 'Two-day community unconference exploring local-first software, open feeds, and civic tech.',
      description:
        'Sessions are scheduled across two full days in Davao City. Exact start and end hours will be announced once the venue is finalized.\n\nTopics include independent publishing, Atom feeds, offline-first web apps, and community archives.',
      language: 'en',
      status: 'scheduled',
      starts_at: '2027-06-12',
      ends_at: '2027-06-13',
      location: {
        type: 'physical',
        physical: {
          status: 'to_be_announced',
          address: {
            locality: 'Davao City',
            country: 'PH'
          },
          instructions: 'Venue details will be posted in this feed once confirmed.'
        }
      },
      organizer: {
        name: 'Davao Open Web',
        url: `${origin}/demo/events.atom`
      },
      publisher: {
        name: 'Mindanao Civic Tech Collective',
        url: `${origin}/demo/events.atom`
      },
      registration: {
        required: true,
        status: 'open',
        url: `${origin}/demo/events/mindanao-open-web-2027/?register=1`
      },
      tags: ['unconference', 'local-first', 'mindanao'],
      updated_at: '2027-01-25T10:30:00Z'
    })
  },
  {
    slug: 'davao-hack-day-2027',
    published: '2027-01-05T03:00:00Z',
    updated: '2027-01-28T06:00:00Z',
    summary:
      'Cancelled: was scheduled Apr 10, 2027 in Davao City. Venue maintenance; registration links are no longer active.',
    feedPath: '/demo/events.atom',
    feedTitle: 'Davao Open Web Demo Events',
    lastModified: DEMO_LAST_MODIFIED,
    build: (origin) => ({
      openajang: '0.1',
      type: 'event',
      id: 'urn:openajang:demo:davao-hack-day-2027',
      url: `${origin}/demo/events/davao-hack-day-2027/`,
      title: 'Davao Hack Day 2027',
      summary: 'One-day civic data sprint (cancelled).',
      description:
        'This event has been cancelled because the host venue is undergoing scheduled electrical maintenance.\n\nWe plan to announce a new gathering later in the year.',
      language: 'en',
      status: 'cancelled',
      status_note: 'Cancelled due to scheduled venue maintenance. Do not travel to the venue.',
      starts_at: '2027-04-10T09:00:00+08:00',
      ends_at: '2027-04-10T17:00:00+08:00',
      time_zone: 'Asia/Manila',
      location: {
        type: 'physical',
        physical: {
          status: 'confirmed',
          name: 'Matina Civic Hall',
          address: {
            locality: 'Davao City',
            region: 'Davao del Sur',
            country: 'PH'
          }
        }
      },
      organizer: {
        name: 'Davao Open Web',
        url: `${origin}/demo/events.atom`
      },
      registration: {
        required: true,
        status: 'open',
        url: `${origin}/demo/events/davao-hack-day-2027/?register=1`
      },
      tags: ['hack-day', 'civic-tech', 'cancelled'],
      updated_at: '2027-01-28T06:00:00Z'
    })
  }
];

export const INDIE_MAKERS_EVENT_DEFINITIONS: readonly DemoEventDefinition[] = [
  {
    slug: 'weekend-ship-club-2027',
    published: '2027-02-02T03:00:00Z',
    updated: '2027-02-10T06:00:00Z',
    summary:
      'Jun 19, 2027 (2:00 PM Asia/Manila) · In person at Kapehan sa Barrio, Davao City · Drop in, free admission.',
    feedPath: '/demo/indie-makers.atom',
    feedTitle: 'Davao Indie Makers Demo',
    lastModified: INDIE_MAKERS_LAST_MODIFIED,
    build: (origin) => ({
      openajang: '0.1',
      type: 'event',
      id: 'urn:openajang:demo:weekend-ship-club-2027',
      url: `${origin}/demo/events/weekend-ship-club-2027/`,
      title: 'Weekend Ship Club Davao',
      summary: 'Casual Saturday coffee shop build session for solo makers and small teams.',
      description:
        'Bring a laptop, a side project, and one small goal to finish before dinner.\n\nQuick check-ins start at 2:15 PM, followed by focused coworking and wrap-up demos at 5:30 PM.',
      language: 'en',
      status: 'scheduled',
      starts_at: '2027-06-19T14:00:00+08:00',
      ends_at: '2027-06-19T18:00:00+08:00',
      time_zone: 'Asia/Manila',
      image: {
        url: `${origin}/demo/posters/weekend-ship-club-2027.svg`,
        alt: 'Geometric poster for Weekend Ship Club Davao with a coral sun disc and deep ink blocks on warm chalk.',
        width: 720,
        height: 720
      },
      series: {
        id: 'urn:openajang:demo:series:weekend-ship-club',
        title: 'Weekend Ship Club',
        url: `${origin}/demo/indie-makers.atom`
      },
      location: {
        type: 'physical',
        physical: {
          status: 'confirmed',
          name: 'Kapehan sa Barrio',
          url: 'https://kapehan.example.org/barrio',
          address: {
            street: '18 Torres St',
            locality: 'Davao City',
            region: 'Davao del Sur',
            postal_code: '8000',
            country: 'PH'
          },
          instructions: 'Look for the long wooden table near the back window.'
        }
      },
      organizer: {
        name: 'Davao Indie Makers',
        url: `${origin}/demo/indie-makers.atom`,
        email: 'makers@davaoindie.example.org'
      },
      registration: {
        required: false,
        status: 'open',
        url: `${origin}/demo/events/weekend-ship-club-2027/?rsvp=1`,
        instructions: 'Walk-ins are welcome. RSVP helps us reserve enough chairs.'
      },
      tickets: [
        {
          id: 'free',
          name: 'Free Admission',
          description: 'Join the session for free; order your own coffee at the counter.',
          price: { amount: '0.00', currency: 'PHP' },
          availability: 'available'
        }
      ],
      tags: ['makers', 'coworking', 'davao'],
      updated_at: '2027-02-10T06:00:00Z'
    })
  },
  {
    slug: 'open-source-show-and-tell-2027',
    published: '2027-02-04T05:00:00Z',
    updated: '2027-02-10T06:00:00Z',
    summary:
      'Jul 3, 2027 (7:30 PM Asia/Manila) · Online video call · Registration required.',
    feedPath: '/demo/indie-makers.atom',
    feedTitle: 'Davao Indie Makers Demo',
    lastModified: INDIE_MAKERS_LAST_MODIFIED,
    build: (origin) => ({
      openajang: '0.1',
      type: 'event',
      id: 'urn:openajang:demo:open-source-show-and-tell-2027',
      url: `${origin}/demo/events/open-source-show-and-tell-2027/`,
      title: 'Open Source Show and Tell',
      summary: 'Virtual evening demo night featuring five-minute walkthroughs of indie tools and repos.',
      description:
        'Share a library, script, browser extension, or rough prototype you shipped recently.\n\nEach speaker gets five minutes for a live demo plus three minutes of Q&A.',
      language: 'en',
      status: 'scheduled',
      starts_at: '2027-07-03T19:30:00+08:00',
      ends_at: '2027-07-03T21:00:00+08:00',
      time_zone: 'Asia/Manila',
      image: {
        url: `${origin}/demo/posters/open-source-show-and-tell-2027.svg`,
        alt: 'Geometric poster for Open Source Show and Tell showing concentric sky blue broadcast rings, emerald signal nodes, and a coral core pulse.',
        width: 720,
        height: 720
      },
      location: {
        type: 'virtual',
        virtual: {
          url: 'https://meet.example.org/davao-indie-makers',
          instructions: 'Browser link opens 10 minutes before the first demo.'
        }
      },
      organizer: {
        name: 'Davao Indie Makers',
        url: `${origin}/demo/indie-makers.atom`
      },
      registration: {
        required: true,
        status: 'open',
        url: `${origin}/demo/events/open-source-show-and-tell-2027/?register=1`,
        instructions: 'Register ahead of time to claim a five-minute demo slot.'
      },
      tags: ['open-source', 'demos', 'virtual'],
      updated_at: '2027-02-10T06:00:00Z'
    })
  }
];

export const ALL_DEMO_EVENT_DEFINITIONS: readonly DemoEventDefinition[] = [
  ...DEMO_EVENT_DEFINITIONS,
  ...INDIE_MAKERS_EVENT_DEFINITIONS
];

const DEMO_FEEDS: readonly DemoFeedDefinition[] = [
  {
    routePath: '/events.atom',
    publicPath: '/demo/events.atom',
    title: 'Davao Open Web Demo Events',
    authorName: 'Davao Open Web',
    updated: DEMO_FEED_UPDATED,
    lastModified: DEMO_LAST_MODIFIED,
    events: DEMO_EVENT_DEFINITIONS
  },
  {
    routePath: '/indie-makers.atom',
    publicPath: '/demo/indie-makers.atom',
    title: 'Davao Indie Makers Demo',
    authorName: 'Davao Indie Makers',
    updated: INDIE_MAKERS_FEED_UPDATED,
    lastModified: INDIE_MAKERS_LAST_MODIFIED,
    events: INDIE_MAKERS_EVENT_DEFINITIONS
  }
];

function computeEtag(body: string): string {
  const hash = createHash('sha256').update(body, 'utf8').digest('hex').slice(0, 16);
  return `"tapok-demo-${hash}"`;
}

function matchesIfNoneMatch(header: string | undefined, etag: string): boolean {
  if (!header) return false;
  const trimmed = header.trim();
  if (trimmed === '*') return true;
  const normalize = (tag: string) => tag.trim().replace(/^W\//, '');
  const target = normalize(etag);
  return trimmed.split(',').some((candidate) => normalize(candidate) === target);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildAtomFeedXml(origin: string, feed: DemoFeedDefinition): string {
  const feedUrl = `${origin}${feed.publicPath}`;
  const { xml } = renderAtomFeed({
    config: {
      id: feedUrl,
      title: feed.title,
      author: { name: feed.authorName },
      selfUrl: feedUrl,
      alternateUrl: `${origin}/demo/events/${feed.events[0].slug}/`,
      updatedAt: feed.updated
    },
    entries: feed.events.map((def) => ({
      event: def.build(origin),
      documentUrl: `${origin}/demo/events/${def.slug}/event.openajang.json`,
      publishedAt: def.published,
      updatedAt: def.updated,
      summary: def.summary
    }))
  });
  return xml;
}

function buildEventHtml(origin: string, def: DemoEventDefinition): string {
  const event = def.build(origin);
  const feedUrl = `${origin}${def.feedPath}`;
  const docUrl = `${origin}/demo/events/${def.slug}/event.openajang.json`;
  const paragraphs = (event.description ?? '')
    .split('\n\n')
    .map((p) => `<p>${escapeHtml(p)}</p>`)
    .join('\n    ');

  const statusLine =
    event.status === 'cancelled'
      ? `<p><strong>Status: Cancelled.</strong> ${escapeHtml(event.status_note ?? '')}</p>`
      : `<p><strong>Status:</strong> ${escapeHtml(event.status)}</p>`;

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(event.title)}</title>
    <link rel="alternate" type="${MEDIA_TYPE}" href="${escapeHtml(docUrl)}" />
    <link rel="alternate" type="application/atom+xml" href="${escapeHtml(feedUrl)}" title="${escapeHtml(def.feedTitle)}" />
  </head>
  <body>
    <main>
      <h1>${escapeHtml(event.title)}</h1>
      ${statusLine}
      <p>${escapeHtml(event.summary ?? '')}</p>
      ${paragraphs}
      <p><a href="${escapeHtml(docUrl)}">OpenAjang JSON document</a> · <a href="${escapeHtml(feedUrl)}">Atom feed</a></p>
    </main>
  </body>
</html>
`;
}

const DEMO_POSTERS: Record<string, string> = {
  'davao-build-night-2027.svg': `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="720" viewBox="0 0 720 720" role="img" aria-label="Davao Build Night 2027 geometric illustration">
  <rect width="720" height="720" fill="#0d1b2a" />
  <rect x="0" y="544" width="720" height="176" fill="#13253a" />
  <rect x="72" y="216" width="124" height="360" rx="18" fill="#16324f" />
  <rect x="220" y="108" width="136" height="468" rx="18" fill="#0284c7" />
  <rect x="380" y="180" width="132" height="396" rx="18" fill="#38bdf8" />
  <rect x="536" y="136" width="112" height="440" rx="18" fill="#0369a1" />
  <rect x="100" y="256" width="68" height="36" rx="10" fill="#38bdf8" />
  <rect x="100" y="312" width="68" height="36" rx="10" fill="#fbbf24" />
  <rect x="252" y="148" width="72" height="36" rx="10" fill="#f5f3ed" />
  <rect x="252" y="204" width="72" height="36" rx="10" fill="#38bdf8" />
  <rect x="412" y="220" width="68" height="36" rx="10" fill="#0d1b2a" />
  <rect x="564" y="176" width="56" height="36" rx="10" fill="#fbbf24" />
  <rect x="564" y="232" width="56" height="36" rx="10" fill="#f5f3ed" />
  <path d="M 164 560 A 196 196 0 0 1 556 560" fill="none" stroke="#e04f33" stroke-width="34" stroke-linecap="round" />
  <path d="M 232 560 A 128 128 0 0 1 488 560" fill="none" stroke="#fbbf24" stroke-width="20" stroke-linecap="round" />
  <circle cx="360" cy="488" r="76" fill="#d9482e" />
  <circle cx="360" cy="488" r="34" fill="#f5f3ed" />
  <circle cx="360" cy="300" r="18" fill="#fbbf24" />
  <rect x="116" y="564" width="488" height="24" rx="12" fill="#0d1b2a" />
  <rect x="72" y="616" width="248" height="22" rx="11" fill="#0284c7" />
  <rect x="344" y="616" width="120" height="22" rx="11" fill="#fbbf24" />
  <rect x="488" y="616" width="160" height="22" rx="11" fill="#e04f33" />
</svg>
`,
  'weekend-ship-club-2027.svg': `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="720" viewBox="0 0 720 720" role="img" aria-label="Weekend Ship Club Davao geometric illustration">
  <rect width="720" height="720" fill="#f5f3ed" />
  <rect x="0" y="508" width="720" height="212" fill="#e8e4d8" />
  <circle cx="360" cy="304" r="196" fill="#d9482e" />
  <circle cx="360" cy="304" r="126" fill="#e04f33" />
  <circle cx="360" cy="304" r="64" fill="#fbbf24" />
  <rect x="88" y="88" width="120" height="44" rx="22" fill="#0284c7" />
  <circle cx="604" cy="110" r="26" fill="#f59e0b" />
  <rect x="88" y="424" width="184" height="168" rx="18" fill="#0d1b2a" />
  <rect x="296" y="360" width="128" height="232" rx="18" fill="#0d1b2a" />
  <rect x="448" y="456" width="184" height="136" rx="18" fill="#0d1b2a" />
  <rect x="120" y="460" width="52" height="28" rx="8" fill="#fbbf24" />
  <rect x="188" y="460" width="52" height="28" rx="8" fill="#38bdf8" />
  <rect x="328" y="396" width="64" height="32" rx="8" fill="#f5f3ed" />
  <rect x="328" y="448" width="64" height="32" rx="8" fill="#e04f33" />
  <rect x="480" y="492" width="120" height="28" rx="8" fill="#38bdf8" />
  <path d="M 88 640 Q 178 604 268 640 T 448 640 T 628 640" fill="none" stroke="#0284c7" stroke-width="26" stroke-linecap="round" />
  <circle cx="164" cy="340" r="20" fill="#38bdf8" />
  <circle cx="564" cy="372" r="20" fill="#fbbf24" />
</svg>
`,
  'open-source-show-and-tell-2027.svg': `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="720" viewBox="0 0 720 720" role="img" aria-label="Open Source Show and Tell geometric illustration">
  <defs>
    <linearGradient id="skyBroadcast" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#0369a1" />
      <stop offset="100%" stop-color="#075985" />
    </linearGradient>
  </defs>
  <rect width="720" height="720" fill="url(#skyBroadcast)" />
  <circle cx="360" cy="360" r="286" fill="none" stroke="#38bdf8" stroke-opacity="0.28" stroke-width="4" />
  <circle cx="360" cy="360" r="224" fill="none" stroke="#38bdf8" stroke-opacity="0.46" stroke-width="6" />
  <circle cx="360" cy="360" r="160" fill="none" stroke="#38bdf8" stroke-opacity="0.72" stroke-width="8" />
  <circle cx="360" cy="360" r="102" fill="none" stroke="#bae6fd" stroke-opacity="0.55" stroke-width="4" />
  <line x1="360" y1="136" x2="360" y2="290" stroke="#34d399" stroke-width="8" stroke-linecap="round" />
  <line x1="136" y1="360" x2="290" y2="360" stroke="#34d399" stroke-width="8" stroke-linecap="round" />
  <line x1="430" y1="360" x2="584" y2="360" stroke="#34d399" stroke-width="8" stroke-linecap="round" />
  <line x1="360" y1="430" x2="360" y2="584" stroke="#34d399" stroke-width="8" stroke-linecap="round" />
  <circle cx="360" cy="360" r="76" fill="#f06548" />
  <circle cx="360" cy="360" r="34" fill="#fef2ee" />
  <circle cx="360" cy="136" r="22" fill="#34d399" />
  <circle cx="360" cy="136" r="8" fill="#0d1b2a" />
  <circle cx="136" cy="360" r="22" fill="#34d399" />
  <circle cx="136" cy="360" r="8" fill="#0d1b2a" />
  <circle cx="584" cy="360" r="22" fill="#34d399" />
  <circle cx="584" cy="360" r="8" fill="#0d1b2a" />
  <circle cx="360" cy="584" r="22" fill="#34d399" />
  <circle cx="360" cy="584" r="8" fill="#0d1b2a" />
  <circle cx="202" cy="202" r="14" fill="#fbbf24" />
  <circle cx="518" cy="518" r="14" fill="#fbbf24" />
  <circle cx="518" cy="202" r="14" fill="#bae6fd" />
  <circle cx="202" cy="518" r="14" fill="#bae6fd" />
</svg>
`
};

function getPublicOrigin(req: Request): string {
  const url = new URL(req.url);
  const rawProto = req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  const proto = rawProto === 'https' || rawProto === 'http' ? `${rawProto}:` : url.protocol;
  const rawHost = req.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const host = rawHost || req.headers.get('host')?.trim() || url.host;
  return `${proto}//${host}`;
}

export function createDemoApp(): Hono {
  const app = new Hono();

  for (const feed of DEMO_FEEDS) {
    app.get(feed.routePath, (c) => {
      const origin = getPublicOrigin(c.req.raw);
      const xml = buildAtomFeedXml(origin, feed);
      const etag = computeEtag(xml);

      if (matchesIfNoneMatch(c.req.header('if-none-match'), etag)) {
        return c.body(null, 304, {
          ETag: etag,
          'Last-Modified': feed.lastModified
        });
      }

      return c.body(xml, 200, {
        'Content-Type': 'application/atom+xml; charset=utf-8',
        ETag: etag,
        'Last-Modified': feed.lastModified,
        'Cache-Control': 'public, max-age=60'
      });
    });
  }

  app.get('/posters/:filename', (c) => {
    const filename = c.req.param('filename');
    const svg = DEMO_POSTERS[filename];
    if (!svg) {
      return c.text('Demo poster not found', 404);
    }

    return c.body(svg, 200, {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600'
    });
  });

  app.get('/events/:slug/event.openajang.json', (c) => {
    const slug = c.req.param('slug');
    const def = ALL_DEMO_EVENT_DEFINITIONS.find((entry) => entry.slug === slug);
    if (!def) {
      return c.json({ error: 'Demo event not found' }, 404);
    }

    const origin = getPublicOrigin(c.req.raw);
    const json = JSON.stringify(def.build(origin), null, 2);
    const etag = computeEtag(json);

    if (matchesIfNoneMatch(c.req.header('if-none-match'), etag)) {
      return c.body(null, 304, {
        ETag: etag,
        'Last-Modified': def.lastModified
      });
    }

    return c.body(json, 200, {
      'Content-Type': `${MEDIA_TYPE}; charset=utf-8`,
      ETag: etag,
      'Last-Modified': def.lastModified,
      'Cache-Control': 'public, max-age=60'
    });
  });

  app.get('/events/:slug/', (c) => {
    const slug = c.req.param('slug');
    const def = ALL_DEMO_EVENT_DEFINITIONS.find((entry) => entry.slug === slug);
    if (!def) {
      return c.text('Demo event not found', 404);
    }

    const origin = getPublicOrigin(c.req.raw);
    return c.html(buildEventHtml(origin, def));
  });

  app.get('/events/:slug', (c) => {
    const slug = c.req.param('slug');
    const def = ALL_DEMO_EVENT_DEFINITIONS.find((entry) => entry.slug === slug);
    if (!def) {
      return c.text('Demo event not found', 404);
    }
    return c.redirect(`/demo/events/${slug}/`, 301);
  });

  return app;
}
