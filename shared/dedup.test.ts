import { describe, expect, it } from 'vitest';
import type { DirectoryFeedRole } from './directory.js';
import {
  deduplicateEventCandidates,
  normalizeDedupUrl,
  type DedupCandidate,
} from './dedup.js';

interface TestCandidate {
  id: string;
  feedId: string;
  feedTitle: string;
  role: DirectoryFeedRole;
  url?: string;
  sameAs?: string[];
  title?: string;
  startsAt?: string;
  venue?: string;
}

const ROLE_PRIORITY: Record<DirectoryFeedRole, number> = {
  publisher: 0,
  community: 1,
  directory: 2,
  converter: 3,
};

function compareByRole(a: TestCandidate, b: TestCandidate): number {
  const roleDiff = ROLE_PRIORITY[a.role] - ROLE_PRIORITY[b.role];
  if (roleDiff !== 0) return roleDiff;
  const titleDiff = a.feedTitle.toLowerCase().localeCompare(b.feedTitle.toLowerCase());
  if (titleDiff !== 0) return titleDiff;
  return a.feedId.localeCompare(b.feedId);
}

function toDedupCandidate(item: TestCandidate): DedupCandidate<TestCandidate> {
  return {
    value: item,
    eventId: item.id,
    url: item.url,
    sameAs: item.sameAs,
    feedTitle: item.feedTitle,
  };
}

describe('normalizeDedupUrl', () => {
  it('normalizes host case, www prefix, hash fragments, default ports, and non-root trailing slashes', () => {
    expect(
      normalizeDedupUrl('  https://WWW.Luma.COM:443/event/evt-123///#rsvp  '),
    ).toBe('https://luma.com/event/evt-123');
    expect(normalizeDedupUrl('https://www.example.com/')).toBe(
      'https://example.com/',
    );
    expect(normalizeDedupUrl('https://example.com')).toBe(
      'https://example.com/',
    );
    expect(
      normalizeDedupUrl('http://WWW.Example.org:8080/events/42/?ref=feed#top'),
    ).toBe('http://example.org:8080/events/42?ref=feed');
  });

  it('rejects non-http(s), credentialed, blank, and URN strings', () => {
    expect(normalizeDedupUrl(null)).toBeNull();
    expect(normalizeDedupUrl(undefined)).toBeNull();
    expect(normalizeDedupUrl('')).toBeNull();
    expect(normalizeDedupUrl('   ')).toBeNull();
    expect(normalizeDedupUrl('urn:lintas:meetup:event:317822242')).toBeNull();
    expect(normalizeDedupUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeDedupUrl('mailto:hello@example.com')).toBeNull();
    expect(normalizeDedupUrl('https://user:pass@luma.com/event/1')).toBeNull();
  });
});

describe('deduplicateEventCandidates', () => {
  it('deduplicates identical eventId by role priority and collects sorted alsoInFeedTitles', () => {
    const items: TestCandidate[] = [
      {
        id: 'urn:example:shared',
        feedId: 'bridge',
        feedTitle: 'Meetup Bridge',
        role: 'converter',
      },
      {
        id: 'urn:example:shared',
        feedId: 'dir',
        feedTitle: 'City Directory',
        role: 'directory',
      },
      {
        id: 'urn:example:shared',
        feedId: 'comm',
        feedTitle: 'Alpha Community',
        role: 'community',
      },
      {
        id: 'urn:example:shared',
        feedId: 'pub',
        feedTitle: 'Zeta Official',
        role: 'publisher',
      },
    ];

    const groups = deduplicateEventCandidates(items.map(toDedupCandidate), {
      comparePriority: compareByRole,
    });

    expect(groups).toHaveLength(1);
    expect(groups[0].winner.feedId).toBe('pub');
    expect(groups[0].alsoInFeedTitles).toEqual([
      'Alpha Community',
      'City Directory',
      'Meetup Bridge',
    ]);
    expect(groups[0].members.map((m) => m.feedId)).toEqual([
      'pub',
      'comm',
      'dir',
      'bridge',
    ]);
  });

  it('reconciles same_as to another candidate url regardless of input order', () => {
    const nativeItem: TestCandidate = {
      id: 'urn:webdavao:meetup-sept',
      feedId: 'webdavao',
      feedTitle: 'WebDavao Official',
      role: 'publisher',
      url: 'https://webdavao.org/events/sept-meetup/',
      sameAs: ['https://WWW.LUMA.COM/event/evt-123/#details'],
    };
    const bridgedItem: TestCandidate = {
      id: 'urn:lintas:luma:evt-123',
      feedId: 'luma-bridge',
      feedTitle: 'Luma Bridge',
      role: 'converter',
      url: 'https://luma.com/event/evt-123/',
    };

    for (const ordered of [
      [nativeItem, bridgedItem],
      [bridgedItem, nativeItem],
    ]) {
      const groups = deduplicateEventCandidates(ordered.map(toDedupCandidate), {
        comparePriority: compareByRole,
      });

      expect(groups).toHaveLength(1);
      expect(groups[0].winner.feedId).toBe('webdavao');
      expect(groups[0].alsoInFeedTitles).toEqual(['Luma Bridge']);
    }
  });

  it('reconciles same_as against HTTP(S) eventId and shared same_as transitively', () => {
    const a: TestCandidate = {
      id: 'https://www.organizer.example/events/conf-2027/',
      feedId: 'org-native',
      feedTitle: 'Organizer Native',
      role: 'publisher',
      url: 'https://organizer.example/events/conf-2027/',
    };
    const b: TestCandidate = {
      id: 'urn:directory:conf-2027',
      feedId: 'city-dir',
      feedTitle: 'City Directory',
      role: 'directory',
      sameAs: [
        'https://organizer.example/events/conf-2027#schedule',
        'https://lu.ma/conf-2027/',
      ],
    };
    const c: TestCandidate = {
      id: 'urn:converter:luma:conf-2027',
      feedId: 'luma-converter',
      feedTitle: 'Luma Feed',
      role: 'converter',
      sameAs: ['https://www.lu.ma/conf-2027'],
    };

    const groups = deduplicateEventCandidates([c, b, a].map(toDedupCandidate), {
      comparePriority: compareByRole,
    });

    expect(groups).toHaveLength(1);
    expect(groups[0].winner.feedId).toBe('org-native');
    expect(groups[0].alsoInFeedTitles).toEqual(['City Directory', 'Luma Feed']);
  });

  it('ignores unsafe or non-http(s) same_as values', () => {
    const a: TestCandidate = {
      id: 'urn:example:a',
      feedId: 'feed-a',
      feedTitle: 'Feed A',
      role: 'publisher',
      sameAs: ['javascript:void(0)', 'https://user:pass@evil.example/event/1'],
    };
    const b: TestCandidate = {
      id: 'urn:example:b',
      feedId: 'feed-b',
      feedTitle: 'Feed B',
      role: 'converter',
      url: 'https://user:pass@evil.example/event/1',
      sameAs: ['javascript:void(0)'],
    };

    const groups = deduplicateEventCandidates([a, b].map(toDedupCandidate), {
      comparePriority: compareByRole,
    });

    expect(groups).toHaveLength(2);
  });

  it('does NOT merge co-hosted Meetup events with identical time, title, and venue when lacking same_as', () => {
    const awsUgDavao: TestCandidate = {
      id: 'urn:lintas:meetup:event:317822242',
      feedId: 'aws-ug-davao',
      feedTitle: 'AWS User Group Davao',
      role: 'converter',
      url: 'https://www.meetup.com/aws-user-group-davao/events/317822242/',
      title: 'AWS Community Day Davao',
      startsAt: '2026-12-19T09:00:00+08:00',
      venue: 'UP Mindanao, Davao City',
    };
    const awsSbgUpMin: TestCandidate = {
      id: 'urn:lintas:meetup:event:317822173',
      feedId: 'aws-sbg-up-mindanao',
      feedTitle: 'AWS SBG UP Mindanao',
      role: 'converter',
      url: 'https://www.meetup.com/aws-sbg-up-mindanao/events/317822173/',
      title: 'AWS Community Day Davao',
      startsAt: '2026-12-19T09:00:00+08:00',
      venue: 'UP Mindanao, Davao City',
    };

    const groups = deduplicateEventCandidates(
      [awsUgDavao, awsSbgUpMin].map(toDedupCandidate),
      { comparePriority: compareByRole },
    );

    expect(groups).toHaveLength(2);
    expect(groups.map((g) => g.winner.id)).toEqual([
      'urn:lintas:meetup:event:317822242',
      'urn:lintas:meetup:event:317822173',
    ]);
    expect(groups.every((g) => g.alsoInFeedTitles.length === 0)).toBe(true);
  });

  it('does NOT merge two distinct events that happen to share a generic homepage url without same_as', () => {
    const mayMeetup: TestCandidate = {
      id: 'urn:club:2027-05',
      feedId: 'club',
      feedTitle: 'Local Club',
      role: 'publisher',
      url: 'https://club.example/',
    };
    const juneMeetup: TestCandidate = {
      id: 'urn:club:2027-06',
      feedId: 'club',
      feedTitle: 'Local Club',
      role: 'publisher',
      url: 'https://club.example/',
    };

    const groups = deduplicateEventCandidates(
      [mayMeetup, juneMeetup].map(toDedupCandidate),
      { comparePriority: compareByRole },
    );

    expect(groups).toHaveLength(2);
  });
});
