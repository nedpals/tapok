import { describe, expect, it } from 'vitest';
import {
  deriveBackupNoticeState,
  deriveOpmlNoticeState,
  type SettingsNoticeMutationState,
} from './settingsNoticeState';

function mutationState<TData, TVariables>(
  overrides: Partial<SettingsNoticeMutationState<TData, TVariables>> = {},
): SettingsNoticeMutationState<TData, TVariables> {
  return {
    isError: false,
    errorMessage: null,
    isSuccess: false,
    data: null,
    variables: null,
    ...overrides,
  };
}

describe('deriveBackupNoticeState', () => {
  it('handles idle, export, import, merge, and error states', () => {
    expect(
      deriveBackupNoticeState({
        importState: mutationState(),
        exportSummary: null,
      }),
    ).toEqual({ kind: 'idle' });

    expect(
      deriveBackupNoticeState({
        importState: mutationState(),
        exportSummary: 'Exported 1 events and 2 feeds.',
      }),
    ).toEqual({ kind: 'info', message: 'Exported 1 events and 2 feeds.' });

    expect(
      deriveBackupNoticeState({
        importState: mutationState({
          isSuccess: true,
          data: { importedEvents: 1, importedFeeds: 0 },
          variables: { raw: '{}', mode: 'merge' },
        }),
        exportSummary: null,
      }),
    ).toEqual({
      kind: 'info',
      message: 'Merged 1 new events and 0 new feeds.',
    });

    expect(
      deriveBackupNoticeState({
        importState: mutationState({
          isSuccess: true,
          data: { importedEvents: 2, importedFeeds: 1 },
          variables: { raw: '{}', mode: 'replace' },
        }),
        exportSummary: null,
      }),
    ).toEqual({
      kind: 'info',
      message: 'Imported 2 events and 1 feeds.',
    });

    expect(
      deriveBackupNoticeState({
        importState: mutationState({
          isError: true,
          errorMessage: null,
        }),
        exportSummary: 'Exported 1 events and 2 feeds.',
      }),
    ).toEqual({ kind: 'error', message: 'Could not import backup file.' });
  });
});

describe('deriveOpmlNoticeState', () => {
  it('handles idle, export, import, and error states', () => {
    expect(
      deriveOpmlNoticeState({
        importState: mutationState(),
        exportSummary: null,
      }),
    ).toEqual({ kind: 'idle' });

    expect(
      deriveOpmlNoticeState({
        importState: mutationState(),
        exportSummary: 'Exported 1 followed feed to OPML.',
      }),
    ).toEqual({
      kind: 'info',
      message: 'Exported 1 followed feed to OPML.',
    });

    expect(
      deriveOpmlNoticeState({
        importState: mutationState({
          isSuccess: true,
          data: { addedFeeds: 1, skippedFeeds: 0, failedFeeds: 0 },
          variables: '<opml />',
        }),
        exportSummary: null,
      }),
    ).toEqual({
      kind: 'info',
      message: 'Added 1 feeds (0 already followed, 0 failed).',
    });

    expect(
      deriveOpmlNoticeState({
        importState: mutationState({
          isError: true,
          errorMessage: 'Bad XML',
        }),
        exportSummary: null,
      }),
    ).toEqual({ kind: 'error', message: 'Bad XML' });
  });
});
