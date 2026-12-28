import type { InspectResponse, ParsedAtomFeed } from '@shared/contracts';
import type { AddUrlDialogUnsupportedPreview } from './addUrlState';

export interface UrlBarError {
  title: string | null;
  message: string;
}

export type UrlBarViewState =
  | { kind: 'input'; error: UrlBarError | null }
  | { kind: 'inspecting' }
  | { kind: 'unsupported'; response: AddUrlDialogUnsupportedPreview }
  | {
      kind: 'feed_preview';
      feed: ParsedAtomFeed;
      submitting: boolean;
      error: UrlBarError | null;
    };

export interface DeriveUrlBarViewStateInput {
  validationError: string | null;
  inspecting: boolean;
  inspectError: string | null;
  inspectData: InspectResponse | null | undefined;
  submitting: boolean;
  subscribeError: string | null;
}

export function deriveUrlBarViewState({
  validationError,
  inspecting,
  inspectError,
  inspectData,
  submitting,
  subscribeError,
}: DeriveUrlBarViewStateInput): UrlBarViewState {
  if (inspecting) {
    return { kind: 'inspecting' };
  }

  if (validationError) {
    return {
      kind: 'input',
      error: { title: null, message: validationError },
    };
  }

  if (inspectError) {
    return {
      kind: 'input',
      error: { title: 'Could not check this link', message: inspectError },
    };
  }

  if (inspectData?.kind === 'unsupported') {
    return { kind: 'unsupported', response: inspectData };
  }

  if (inspectData?.kind === 'feed') {
    return {
      kind: 'feed_preview',
      feed: inspectData.feed,
      submitting,
      error: subscribeError
        ? { title: null, message: subscribeError }
        : null,
    };
  }

  return {
    kind: 'input',
    error: subscribeError ? { title: null, message: subscribeError } : null,
  };
}
