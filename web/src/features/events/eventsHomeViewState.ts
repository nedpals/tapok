export type EventsHomeViewState =
  | { kind: 'loading' }
  | { kind: 'empty' }
  | {
      kind: 'timeline';
      hasUpcoming: boolean;
      pastCount: number;
    };

export interface DeriveEventsHomeViewInput {
  loaded: boolean;
  savedEventCount: number;
  hasUpcomingEvents: boolean;
  pastCount: number;
}

export function deriveEventsHomeViewState(
  input: DeriveEventsHomeViewInput,
): EventsHomeViewState {
  if (!input.loaded) {
    return { kind: 'loading' };
  }

  if (input.savedEventCount === 0) {
    return { kind: 'empty' };
  }

  return {
    kind: 'timeline',
    hasUpcoming: input.hasUpcomingEvents,
    pastCount: input.pastCount,
  };
}
