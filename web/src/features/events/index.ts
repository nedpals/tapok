export {
  deriveSourceAttribution,
  type SourceAttribution,
  type SourceAttributionKind,
} from './sourceAttribution';

export {
  buildChatInviteText,
  buildExternalShareIntents,
  buildTapokShareUrl,
  formatShareUrlPreview,
  type ExternalShareIntents,
} from './shareFormatting';

export {
  buildChangeHighlights,
  deriveTrustLabel,
  evaluateCandidateUpdate,
  getHost,
  getOrigin,
  hasRegistrationUrlChanged,
  hasTicketUrlsChanged,
  isPrecisionRefinement,
  mergeValidators,
  type CandidateEvaluation,
  type CandidateEvaluationOptions,
} from './sourceUpdates';

export {
  buildDirectionsUrl,
  buildEventDisplayModel,
  buildIcsExport,
  buildPreviewDisplayModel,
  classifyBucket,
  formatCompactDateTimeLead,
  formatCompactTimeLead,
  formatCountdownLabel,
  formatDateRange,
  formatDisplayDomain,
  formatInstantLabel,
  formatLocation,
  formatTicketPrice,
  formatViewerLocalTime,
  groupAndSortEvents,
  splitPlainTextParagraphs,
  type GroupedEvents,
} from './display';

export {
  buildHostProfiles,
  computeMonogramInitials,
  deriveEventViewState,
  pickHostMonogramTone,
  sanitizeEmail,
  sanitizePhone,
  type DeriveEventViewInput,
  type EventFreshnessState,
  type EventViewState,
  type HostMonogramTone,
  type HostProfile,
} from './eventViewState';

export {
  getEventStatusBadge,
  type EventStatusBadge,
  type EventStatusBadgeOptions,
} from './eventStatus';
export {
  deriveEventsHomeViewState,
  type DeriveEventsHomeViewInput,
  type EventsHomeViewState,
} from './eventsHomeViewState';
export {
  deriveTimelineScrollState,
  TIMELINE_TOP_BAR_HEIGHT,
  type TimelineScrollMetrics,
  type TimelineScrollState,
  type TimelineSection,
} from './timelineScrollState';
export {
  useTimelineScrollState,
  type UseTimelineScrollStateOptions,
} from './useTimelineScrollState';
export {
  SectionJumpNav,
  type SectionJumpNavProps,
} from './components/SectionJumpNav';

export { ConflictPanel, type ConflictPanelProps } from './components/ConflictPanel';
export { DateTile, type DateTileProps } from './components/DateTile';
export {
  EventCoverHero,
  type EventCoverHeroProps,
} from './components/EventCoverHero';
export {
  EventThumbnail,
  type EventThumbnailProps,
} from './components/EventThumbnail';
export {
  ListingRow,
  type EventListingRowProps,
  type FeedEntryListingRowProps,
  type ListingRowProps,
} from './components/ListingRow';
export { EventPage, type EventPageProps } from './components/EventPage';
export { EventPageSkeleton } from './components/EventPageSkeleton';
export {
  EventBookmarkToggle,
  EventSaveButton,
  type EventBookmarkToggleProps,
  type EventSaveButtonProps,
} from './components/EventSaveControls';
export {
  EventScheduleCard,
  type EventScheduleCardProps,
} from './components/EventScheduleCard';
export {
  EventPreviewSheet,
  type EventPreviewSheetProps,
} from './components/EventPreviewSheet';
export {
  EventSheetContent,
  type EventSheetContentProps,
} from './components/EventSheetContent';
export { EventsHome, type EventsHomeProps } from './components/EventsHome';
export { NextUpBlock, type NextUpBlockProps } from './components/NextUpBlock';
export {
  ProvenanceDisclosure,
  type ProvenanceDisclosureProps,
} from './components/ProvenanceDisclosure';
export {
  ShareEventSheet,
  type ShareEventSheetProps,
} from './components/ShareEventSheet';
export { UpdatesStrip, type UpdatesStripProps } from './components/UpdatesStrip';
