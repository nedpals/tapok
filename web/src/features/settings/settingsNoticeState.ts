export type SettingsNoticeState =
  | { kind: 'idle' }
  | { kind: 'info'; message: string }
  | { kind: 'error'; message: string };

export interface SettingsNoticeMutationState<TData, TVariables> {
  isError: boolean;
  errorMessage: string | null;
  isSuccess: boolean;
  data: TData | null;
  variables: TVariables | null;
}

export interface BackupImportResult {
  importedEvents: number;
  importedFeeds: number;
}

export interface BackupImportVariables {
  raw: string;
  mode?: 'merge' | 'replace';
}

export interface DeriveBackupNoticeInput {
  importState: SettingsNoticeMutationState<
    BackupImportResult,
    string | BackupImportVariables
  >;
  exportSummary: string | null;
}

export function deriveBackupNoticeState({
  importState,
  exportSummary,
}: DeriveBackupNoticeInput): SettingsNoticeState {
  if (importState.isError) {
    return {
      kind: 'error',
      message: importState.errorMessage || 'Could not import backup file.',
    };
  }

  if (importState.isSuccess && importState.data) {
    const variables =
      importState.variables && typeof importState.variables !== 'string'
        ? importState.variables
        : null;
    const isMerge = variables?.mode === 'merge';
    return {
      kind: 'info',
      message: isMerge
        ? `Merged ${importState.data.importedEvents} new events and ${importState.data.importedFeeds} new feeds.`
        : `Imported ${importState.data.importedEvents} events and ${importState.data.importedFeeds} feeds.`,
    };
  }

  if (exportSummary) {
    return { kind: 'info', message: exportSummary };
  }

  return { kind: 'idle' };
}

export interface OpmlImportResult {
  addedFeeds: number;
  skippedFeeds: number;
  failedFeeds: number;
}

export interface DeriveOpmlNoticeInput {
  importState: SettingsNoticeMutationState<OpmlImportResult, string>;
  exportSummary: string | null;
}

export function deriveOpmlNoticeState({
  importState,
  exportSummary,
}: DeriveOpmlNoticeInput): SettingsNoticeState {
  if (importState.isError) {
    return {
      kind: 'error',
      message: importState.errorMessage || 'Could not import OPML file.',
    };
  }

  if (importState.isSuccess && importState.data) {
    return {
      kind: 'info',
      message: `Added ${importState.data.addedFeeds} feeds (${importState.data.skippedFeeds} already followed, ${importState.data.failedFeeds} failed).`,
    };
  }

  if (exportSummary) {
    return { kind: 'info', message: exportSummary };
  }

  return { kind: 'idle' };
}
