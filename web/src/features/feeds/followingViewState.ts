export type FollowingSection = 'upcoming' | 'past';

export type FollowingViewMode = 'discover' | 'following';

export type FollowingViewState =
  | { kind: 'loading' }
  | { kind: 'onboarding' }
  | {
      kind: 'timeline';
      upcomingCount: number;
      pastCount: number;
      upcomingFilteredEmpty: boolean;
    }
  | { kind: 'filtered_empty' }
  | { kind: 'feed_empty' }
  | { kind: 'warnings_only' };

export interface DeriveFollowingViewInput {
  mode?: FollowingViewMode;
  loaded: boolean;
  feedCount: number;
  activeGroupCount: number;
  pastCount: number;
  totalUniqueEvents: number;
  hasAnyFilter: boolean;
  hasWarningsOrErrors: boolean;
}

export function deriveFollowingViewState(
  input: DeriveFollowingViewInput,
): FollowingViewState {
  if (!input.loaded) {
    return { kind: 'loading' };
  }

  const mode = input.mode ?? 'following';
  if (mode === 'following' && input.feedCount === 0) {
    return { kind: 'onboarding' };
  }

  if (input.activeGroupCount > 0 || input.pastCount > 0) {
    return {
      kind: 'timeline',
      upcomingCount: input.activeGroupCount,
      pastCount: input.pastCount,
      upcomingFilteredEmpty:
        input.activeGroupCount === 0 &&
        input.pastCount > 0 &&
        input.totalUniqueEvents > 0 &&
        input.hasAnyFilter,
    };
  }

  if (input.totalUniqueEvents > 0 && input.hasAnyFilter) {
    return { kind: 'filtered_empty' };
  }

  if (!input.hasWarningsOrErrors) {
    return { kind: 'feed_empty' };
  }

  return { kind: 'warnings_only' };
}
