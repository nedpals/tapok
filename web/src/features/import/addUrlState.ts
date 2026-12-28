import type { InspectResponse } from '@shared/contracts';

export type AddUrlDialogEventPreview = Extract<InspectResponse, { kind: 'event' }>;
export type AddUrlDialogFeedPreview = Extract<InspectResponse, { kind: 'feed' }>;
export type AddUrlDialogUnsupportedPreview = Extract<
  InspectResponse,
  { kind: 'unsupported' }
>;
