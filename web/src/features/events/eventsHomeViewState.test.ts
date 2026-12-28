import { describe, expect, it } from 'vitest';
import {
  deriveEventsHomeViewState,
  type DeriveEventsHomeViewInput,
} from './eventsHomeViewState';

function makeInput(
  overrides: Partial<DeriveEventsHomeViewInput> = {},
): DeriveEventsHomeViewInput {
  return {
    loaded: true,
    savedEventCount: 1,
    hasUpcomingEvents: true,
    pastCount: 0,
    ...overrides,
  };
}

describe('deriveEventsHomeViewState', () => {
  it('derives loading and empty states before snapshot data exists', () => {
    expect(
      deriveEventsHomeViewState(makeInput({ loaded: false })),
    ).toEqual({ kind: 'loading' });
    expect(
      deriveEventsHomeViewState(makeInput({ savedEventCount: 0 })),
    ).toEqual({ kind: 'empty' });
  });

  it('derives a continuous timeline for upcoming and past saved events', () => {
    expect(deriveEventsHomeViewState(makeInput())).toEqual({
      kind: 'timeline',
      hasUpcoming: true,
      pastCount: 0,
    });

    expect(
      deriveEventsHomeViewState(
        makeInput({
          hasUpcomingEvents: false,
          pastCount: 3,
        }),
      ),
    ).toEqual({
      kind: 'timeline',
      hasUpcoming: false,
      pastCount: 3,
    });
  });
});
