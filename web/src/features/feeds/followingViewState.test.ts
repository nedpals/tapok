import { describe, expect, it } from 'vitest';
import {
  deriveFollowingViewState,
  type DeriveFollowingViewInput,
} from './followingViewState';

function makeInput(
  overrides: Partial<DeriveFollowingViewInput> = {},
): DeriveFollowingViewInput {
  return {
    loaded: true,
    feedCount: 1,
    activeGroupCount: 0,
    pastCount: 0,
    totalUniqueEvents: 0,
    hasAnyFilter: false,
    hasWarningsOrErrors: false,
    ...overrides,
  };
}

describe('deriveFollowingViewState', () => {
  it('returns loading before snapshot hydration and onboarding when 0 feeds exist in following mode', () => {
    expect(deriveFollowingViewState(makeInput({ loaded: false }))).toEqual({
      kind: 'loading',
    });
    expect(deriveFollowingViewState(makeInput({ feedCount: 0 }))).toEqual({
      kind: 'onboarding',
    });
  });

  it('skips onboarding in discover mode when 0 feeds are followed', () => {
    expect(
      deriveFollowingViewState(
        makeInput({ mode: 'discover', feedCount: 0, activeGroupCount: 2 }),
      ),
    ).toEqual({
      kind: 'timeline',
      upcomingCount: 2,
      pastCount: 0,
      upcomingFilteredEmpty: false,
    });

    expect(
      deriveFollowingViewState(makeInput({ mode: 'discover', feedCount: 0 })),
    ).toEqual({ kind: 'feed_empty' });

    expect(
      deriveFollowingViewState(
        makeInput({
          mode: 'discover',
          feedCount: 0,
          hasWarningsOrErrors: true,
        }),
      ),
    ).toEqual({ kind: 'warnings_only' });
  });

  it('returns a continuous timeline when upcoming or past events exist', () => {
    expect(
      deriveFollowingViewState(makeInput({ activeGroupCount: 2 })),
    ).toEqual({
      kind: 'timeline',
      upcomingCount: 2,
      pastCount: 0,
      upcomingFilteredEmpty: false,
    });

    expect(
      deriveFollowingViewState(
        makeInput({ pastCount: 3, totalUniqueEvents: 3 }),
      ),
    ).toEqual({
      kind: 'timeline',
      upcomingCount: 0,
      pastCount: 3,
      upcomingFilteredEmpty: false,
    });

    expect(
      deriveFollowingViewState(
        makeInput({
          pastCount: 2,
          totalUniqueEvents: 3,
          hasAnyFilter: true,
        }),
      ),
    ).toEqual({
      kind: 'timeline',
      upcomingCount: 0,
      pastCount: 2,
      upcomingFilteredEmpty: true,
    });
  });

  it('derives filtered_empty, feed_empty, and warnings_only when no section has matches', () => {
    expect(
      deriveFollowingViewState(
        makeInput({
          totalUniqueEvents: 2,
          hasAnyFilter: true,
        }),
      ),
    ).toEqual({ kind: 'filtered_empty' });

    expect(deriveFollowingViewState(makeInput())).toEqual({
      kind: 'feed_empty',
    });

    expect(
      deriveFollowingViewState(makeInput({ hasWarningsOrErrors: true })),
    ).toEqual({ kind: 'warnings_only' });
  });
});
