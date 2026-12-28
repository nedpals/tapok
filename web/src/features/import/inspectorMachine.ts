import type { InspectResponse } from '@shared/contracts';
import type {
  AddUrlDialogEventPreview,
  AddUrlDialogFeedPreview,
  AddUrlDialogUnsupportedPreview,
} from './addUrlState';

const SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

export function normalizeInspectUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (SCHEME_RE.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export type InspectorSheetState =
  | {
      kind: 'input';
      urlInput: string;
      validationError: string | null;
    }
  | {
      kind: 'inspecting';
      url: string;
      urlInput: string;
      returnFeed: AddUrlDialogFeedPreview | null;
    }
  | {
      kind: 'event_preview';
      urlInput: string;
      preview: AddUrlDialogEventPreview;
      returnFeed: AddUrlDialogFeedPreview | null;
    }
  | {
      kind: 'feed_preview';
      urlInput: string;
      preview: AddUrlDialogFeedPreview;
    }
  | {
      kind: 'unsupported';
      urlInput: string;
      response: AddUrlDialogUnsupportedPreview;
      returnFeed: AddUrlDialogFeedPreview | null;
    }
  | {
      kind: 'error';
      url: string;
      urlInput: string;
      message: string;
      returnFeed: AddUrlDialogFeedPreview | null;
    };

export type InspectorSheetAction =
  | { type: 'set_input'; value: string }
  | { type: 'validation_error'; message: string }
  | {
      type: 'start_inspect';
      url: string;
      returnFeed?: AddUrlDialogFeedPreview | null;
    }
  | { type: 'inspect_succeeded'; response: InspectResponse }
  | { type: 'inspect_failed'; message: string }
  | { type: 'back' }
  | { type: 'reset'; urlInput?: string };

export function createInitialInspectorState(
  urlInput = '',
): InspectorSheetState {
  return {
    kind: 'input',
    urlInput,
    validationError: null,
  };
}

export function inspectorReducer(
  state: InspectorSheetState,
  action: InspectorSheetAction,
): InspectorSheetState {
  switch (action.type) {
    case 'set_input':
      return {
        kind: 'input',
        urlInput: action.value,
        validationError: null,
      };

    case 'validation_error':
      return {
        kind: 'input',
        urlInput: state.urlInput,
        validationError: action.message,
      };

    case 'start_inspect': {
      const inheritedReturnFeed =
        action.returnFeed !== undefined
          ? action.returnFeed
          : state.kind === 'feed_preview'
            ? state.preview
            : 'returnFeed' in state
              ? state.returnFeed
              : null;
      return {
        kind: 'inspecting',
        url: action.url,
        urlInput: state.urlInput || action.url,
        returnFeed: inheritedReturnFeed,
      };
    }

    case 'inspect_succeeded': {
      const returnFeed =
        state.kind === 'inspecting' ? state.returnFeed : null;
      if (action.response.kind === 'event') {
        return {
          kind: 'event_preview',
          urlInput: state.urlInput,
          preview: action.response,
          returnFeed,
        };
      }
      if (action.response.kind === 'feed') {
        return {
          kind: 'feed_preview',
          urlInput: state.urlInput,
          preview: action.response,
        };
      }
      return {
        kind: 'unsupported',
        urlInput: state.urlInput,
        response: action.response,
        returnFeed,
      };
    }

    case 'inspect_failed': {
      const url = state.kind === 'inspecting' ? state.url : state.urlInput;
      const returnFeed =
        state.kind === 'inspecting' ? state.returnFeed : null;
      return {
        kind: 'error',
        url,
        urlInput: state.urlInput,
        message: action.message,
        returnFeed,
      };
    }

    case 'back': {
      if ('returnFeed' in state && state.returnFeed) {
        return {
          kind: 'feed_preview',
          urlInput: state.urlInput,
          preview: state.returnFeed,
        };
      }
      return {
        kind: 'input',
        urlInput: state.urlInput,
        validationError: null,
      };
    }

    case 'reset':
      return createInitialInspectorState(action.urlInput ?? '');
  }
}
