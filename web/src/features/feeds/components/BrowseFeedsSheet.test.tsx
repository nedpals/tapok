// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DirectoryFeedEntry } from '@/lib/suggestedFeeds';
import {
  CommunityDirectoryList,
  getDirectoryCardDomain,
} from './BrowseFeedsSheet';

afterEach(() => {
  cleanup();
});

describe('getDirectoryCardDomain', () => {
  it('prefers websiteUrl host for any role when provided', () => {
    expect(
      getDirectoryCardDomain({
        host: 'feeds.thirdparty.example',
        websiteUrl: 'https://www.meetup.com/durianpy/',
        role: 'converter',
        sourcePlatform: 'Meetup',
      }),
    ).toBe('meetup.com');
  });

  it('omits converter hosting domain when sourcePlatform is set and websiteUrl is absent', () => {
    expect(
      getDirectoryCardDomain({
        host: 'some-converter-host.up.railway.app',
        role: 'converter',
        sourcePlatform: 'Meetup',
      }),
    ).toBeNull();
  });

  it('keeps feed host for converter feeds without sourcePlatform and for native publishers', () => {
    expect(
      getDirectoryCardDomain({
        host: 'converter.example.org',
        role: 'converter',
      }),
    ).toBe('converter.example.org');

    expect(
      getDirectoryCardDomain({
        host: 'www.webdavao.org',
        role: 'publisher',
      }),
    ).toBe('webdavao.org');
  });
});

describe('CommunityDirectoryList', () => {
  it('renders clean role labels without third-party converter hostnames when sourcePlatform is present', () => {
    const feeds: DirectoryFeedEntry[] = [
      {
        id: 'webdavao',
        title: 'webDavao',
        description: 'Web meetups.',
        feedUrl: 'https://webdavao.org/events.atom',
        host: 'webdavao.org',
        tags: ['Davao', 'Web'],
        role: 'publisher',
        isSample: false,
      },
      {
        id: 'durianpy',
        title: 'DurianPy',
        description: 'Python meetups.',
        feedUrl: 'https://thirdparty-host.example/feeds/durianpy.atom',
        host: 'thirdparty-host.example',
        tags: ['Davao', 'Python'],
        role: 'converter',
        sourcePlatform: 'Meetup',
        isSample: false,
      },
      {
        id: 'gdg-davao',
        title: 'GDG Davao',
        description: 'GDG talks.',
        feedUrl: 'https://thirdparty-host.example/feeds/gdg.atom',
        websiteUrl: 'https://gdg.community.dev/gdg-davao/',
        host: 'thirdparty-host.example',
        tags: ['Davao', 'GDG'],
        role: 'converter',
        sourcePlatform: 'GDG',
        isSample: false,
      },
    ];

    render(
      <CommunityDirectoryList
        feeds={feeds}
        followedFeedUrls={new Set(['https://webdavao.org/events.atom'])}
        onFollow={vi.fn()}
      />,
    );

    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(3);

    expect(within(items[0]).getByText('webdavao.org')).toBeTruthy();
    expect(within(items[0]).queryByText('Organizer site')).toBeNull();
    expect(within(items[0]).queryByText('·')).toBeNull();
    expect(
      within(items[0]).getByRole('button', { name: 'Following webDavao' }),
    ).toBeTruthy();

    expect(within(items[1]).queryByText('thirdparty-host.example')).toBeNull();
    expect(within(items[1]).getByText('Bridged from Meetup')).toBeTruthy();

    expect(within(items[2]).getByText('gdg.community.dev')).toBeTruthy();
    expect(within(items[2]).getByText('Bridged from GDG')).toBeTruthy();
    expect(within(items[2]).queryByText('thirdparty-host.example')).toBeNull();
  });

  it('renders a retry StateCard when directory loading fails with no cached feeds', () => {
    const onRetry = vi.fn();

    render(
      <CommunityDirectoryList
        feeds={[]}
        followedFeedUrls={new Set()}
        error="Directory request failed"
        onRetry={onRetry}
        onFollow={vi.fn()}
      />,
    );

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText('Could not load communities')).toBeTruthy();
    expect(screen.getByText('Directory request failed')).toBeTruthy();
    screen.getByRole('button', { name: 'Retry' }).click();
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
