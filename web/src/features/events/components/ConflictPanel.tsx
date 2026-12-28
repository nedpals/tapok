import { useId } from 'react';
import { eventId } from '@openajang/core';
import { AlertTriangle, ShieldAlert } from 'lucide-react';
import { formatDateRange, formatLocation } from '../display';
import { deriveTrustLabel, hasEventDatesChanged } from '../sourceUpdates';
import type { SavedEventRecord, SourceConflict, TrustLabel } from '@/features/reader/types';
import { Badge, Button, Notice } from '@/ui';
import { getSafeHost } from '@/lib/format';

export interface ConflictPanelProps {
  record: SavedEventRecord;
  conflict: SourceConflict;
  pendingDecision?: 'keep_current' | 'switch_source' | null;
  onResolve: (decision: 'keep_current' | 'switch_source') => void | Promise<void>;
}

function describeReason(
  reason: SourceConflict['reason'],
  isCandidateSourceLinked: boolean,
): string {
  switch (reason) {
    case 'different_origin':
      return isCandidateSourceLinked
        ? 'A source-linked publisher served a document with the same event ID from another origin.'
        : 'Another origin published a document with the same event ID.';
    case 'different_event_id':
      return isCandidateSourceLinked
        ? 'A source-linked publisher returned a document with a different event ID.'
        : 'The source returned a document with a different event ID.';
    case 'rediscovery_origin_change':
      return 'Rediscovery pointed to a document hosted on a different origin.';
  }
}

function describeReviewFocus(options: {
  linksChanged: boolean;
  datesChanged: boolean;
  isDifferentId: boolean;
}): string {
  if (options.linksChanged && options.datesChanged) {
    return 'Check the registration link and date before switching.';
  }
  if (options.linksChanged) {
    return 'Check the registration and ticket links before switching.';
  }
  if (options.isDifferentId && options.datesChanged) {
    return 'Check the date and event ID before switching.';
  }
  if (options.isDifferentId) {
    return 'Compare the event ID and publisher before switching.';
  }
  return 'Compare both sources before switching.';
}

function trustBadgeLabel(label: TrustLabel): string {
  return label === 'source_linked' ? 'Source-linked' : 'Unverified source';
}

interface FieldLabelProps {
  label: string;
  diffLabel?: string;
  diffTone?: 'warning' | 'danger';
}

function FieldLabel({ label, diffLabel, diffTone = 'warning' }: FieldLabelProps) {
  return (
    <dt className="flex items-center justify-between gap-2 text-xs text-ink-subtle">
      <span>{label}</span>
      {diffLabel ? (
        <span
          className={
            diffTone === 'danger'
              ? 'font-medium text-danger'
              : 'font-medium text-warning'
          }
        >
          {diffLabel}
        </span>
      ) : null}
    </dt>
  );
}

interface ConflictSourceCardProps {
  heading: string;
  trustLabel: TrustLabel;
  host: string;
  effectiveId: string;
  publisher: string | null;
  documentUrl: string;
  dateLabel: string;
  locationLabel: string;
  registrationUrl: string;
  ticketUrls: string;
  isDifferentId: boolean;
  datesChanged: boolean;
  registrationUrlChanged: boolean;
  ticketUrlsChanged: boolean;
  highlighted?: boolean;
}

function ConflictSourceCard({
  heading,
  trustLabel,
  host,
  effectiveId,
  publisher,
  documentUrl,
  dateLabel,
  locationLabel,
  registrationUrl,
  ticketUrls,
  isDifferentId,
  datesChanged,
  registrationUrlChanged,
  ticketUrlsChanged,
  highlighted = false,
}: ConflictSourceCardProps) {
  return (
    <div
      className={
        highlighted
          ? 'min-w-0 rounded-xl border border-warning-border bg-canvas p-3.5'
          : 'min-w-0 rounded-xl border border-line bg-canvas p-3.5'
      }
    >
      <div className="space-y-1 border-b border-line/80 pb-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-ink">{heading}</h3>
          <Badge tone={trustLabel === 'source_linked' ? 'positive' : 'warning'}>
            {trustBadgeLabel(trustLabel)}
          </Badge>
        </div>
        <p className="truncate font-mono text-xs text-ink-muted">{host}</p>
      </div>
      <dl className="mt-2.5 space-y-2.5 text-[13px]">
        <div className="space-y-0.5">
          <FieldLabel label="Publisher" />
          <dd className={publisher ? 'text-xs font-medium text-ink' : 'text-xs text-ink-muted'}>
            {publisher ?? 'Not specified'}
          </dd>
        </div>
        <div className="space-y-0.5">
          <FieldLabel
            label="Effective Event ID"
            diffLabel={isDifferentId ? 'Different' : undefined}
            diffTone="warning"
          />
          <dd
            className={
              isDifferentId
                ? 'break-all rounded-[var(--radius-control)] bg-warning-soft px-2 py-1 font-mono text-xs text-warning'
                : 'break-all font-mono text-xs text-ink'
            }
          >
            {effectiveId}
          </dd>
        </div>
        <div className="space-y-0.5">
          <FieldLabel
            label="When"
            diffLabel={datesChanged ? 'Changed' : undefined}
            diffTone="warning"
          />
          <dd
            className={
              datesChanged
                ? 'tabular rounded-[var(--radius-control)] bg-warning-soft px-2 py-1 text-warning'
                : 'tabular text-ink'
            }
          >
            {dateLabel}
          </dd>
        </div>
        <div className="space-y-0.5">
          <FieldLabel label="Where" />
          <dd className="text-ink">{locationLabel}</dd>
        </div>
        <div className="space-y-0.5">
          <FieldLabel
            label="Registration URL"
            diffLabel={registrationUrlChanged ? 'Changed' : undefined}
            diffTone="danger"
          />
          <dd
            className={
              registrationUrlChanged
                ? 'break-all rounded-[var(--radius-control)] bg-danger-soft px-2 py-1 font-mono text-xs text-danger'
                : 'break-all font-mono text-xs text-ink'
            }
          >
            {registrationUrl}
          </dd>
        </div>
        {ticketUrlsChanged ? (
          <div className="space-y-0.5">
            <FieldLabel
              label="Ticket URLs"
              diffLabel="Changed"
              diffTone="danger"
            />
            <dd className="break-all rounded-[var(--radius-control)] bg-danger-soft px-2 py-1 font-mono text-xs text-danger">
              {ticketUrls}
            </dd>
          </div>
        ) : null}
        <div className="space-y-0.5 border-t border-line/70 pt-2">
          <FieldLabel label="Document URL" />
          <dd className="break-all font-mono text-xs text-ink-muted">{documentUrl}</dd>
        </div>
      </dl>
    </div>
  );
}

export function ConflictPanel({
  record,
  conflict,
  pendingDecision = null,
  onResolve,
}: ConflictPanelProps) {
  const headingId = useId();
  const currentHost = getSafeHost(record.sourceBinding.documentUrl);
  const candidateHost = getSafeHost(conflict.candidateProvenance.documentUrl);
  const candidateId = eventId(conflict.candidateEvent);
  const isDifferentId =
    conflict.reason === 'different_event_id' || candidateId !== record.id;
  const currentTrustLabel = record.sourceBinding.trustLabel;
  const candidateTrustLabel = deriveTrustLabel(
    conflict.candidateProvenance,
    conflict.candidateRelationshipWarnings,
    conflict.candidateSourceRelationship,
  );
  const datesChanged =
    conflict.datesChanged ?? hasEventDatesChanged(record.event, conflict.candidateEvent);
  const linksChanged = conflict.registrationUrlChanged || conflict.ticketUrlsChanged;
  const showDateRisk = isDifferentId && datesChanged;

  const currentPublisher = record.event.publisher?.name?.trim() || null;
  const candidatePublisher = conflict.candidateEvent.publisher?.name?.trim() || null;
  const currentDate = formatDateRange(record.event).primary;
  const candidateDate = formatDateRange(conflict.candidateEvent).primary;
  const currentLocation = formatLocation(record.event).summary;
  const candidateLocation = formatLocation(conflict.candidateEvent).summary;

  const currentRegUrl = record.event.registration?.url ?? 'None published';
  const candidateRegUrl = conflict.candidateEvent.registration?.url ?? 'None published';
  const currentTicketUrls =
    record.event.tickets
      ?.map((t) => t.url)
      .filter((u): u is string => Boolean(u))
      .join(', ') || 'None published';
  const candidateTicketUrls =
    conflict.candidateEvent.tickets
      ?.map((t) => t.url)
      .filter((u): u is string => Boolean(u))
      .join(', ') || 'None published';

  const handleDecision = (decision: 'keep_current' | 'switch_source') => {
    void onResolve(decision);
  };

  const linkRiskMessage =
    conflict.registrationUrlChanged && conflict.ticketUrlsChanged
      ? 'Both the registration URL and ticket URLs differ in the new source.'
      : conflict.registrationUrlChanged
        ? 'The registration URL differs in the new source. Confirm you trust the new host before opening it.'
        : 'One or more ticket URLs differ in the new source. Confirm you trust the new seller before paying.';

  return (
    <section
      aria-labelledby={headingId}
      className="rounded-2xl border border-warning-border bg-warning-soft p-4"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle
          className="mt-0.5 size-4 shrink-0 text-warning-icon"
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1 space-y-1">
          <h2 id={headingId} className="text-sm font-semibold text-warning">
            Source conflict
          </h2>
          <p className="text-[13px] leading-5 text-warning">
            {describeReason(conflict.reason, candidateTrustLabel === 'source_linked')}{' '}
            {describeReviewFocus({ linksChanged, datesChanged, isDifferentId })}
          </p>
        </div>
      </div>

      {linksChanged ? (
        <Notice
          tone="danger"
          className="mt-3"
          icon={<ShieldAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />}
          title={
            showDateRisk
              ? 'Payment links and event dates changed'
              : 'Payment or registration links changed'
          }
        >
          <p>{linkRiskMessage}</p>
          {showDateRisk ? (
            <p className="mt-1">
              The event date or time zone also differs. An organizer may have reused an
              annual event page.
            </p>
          ) : null}
        </Notice>
      ) : showDateRisk ? (
        <Notice tone="warning" className="mt-3 bg-canvas" title="Event dates differ">
          The new document lists a different date or time zone. An organizer may
          have reused an annual event page, so check the date before switching.
        </Notice>
      ) : null}

      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <ConflictSourceCard
          heading="Current source"
          trustLabel={currentTrustLabel}
          host={currentHost}
          effectiveId={record.id}
          publisher={currentPublisher}
          documentUrl={record.sourceBinding.documentUrl}
          dateLabel={currentDate}
          locationLabel={currentLocation}
          registrationUrl={currentRegUrl}
          ticketUrls={currentTicketUrls}
          isDifferentId={isDifferentId}
          datesChanged={datesChanged}
          registrationUrlChanged={conflict.registrationUrlChanged}
          ticketUrlsChanged={conflict.ticketUrlsChanged}
        />
        <ConflictSourceCard
          heading="New candidate"
          trustLabel={candidateTrustLabel}
          host={candidateHost}
          effectiveId={candidateId}
          publisher={candidatePublisher}
          documentUrl={conflict.candidateProvenance.documentUrl}
          dateLabel={candidateDate}
          locationLabel={candidateLocation}
          registrationUrl={candidateRegUrl}
          ticketUrls={candidateTicketUrls}
          isDifferentId={isDifferentId}
          datesChanged={datesChanged}
          registrationUrlChanged={conflict.registrationUrlChanged}
          ticketUrlsChanged={conflict.ticketUrlsChanged}
          highlighted
        />
      </div>

      {isDifferentId ? (
        <p className="mt-3 text-xs leading-5 text-warning">
          Switching replaces this saved listing with the new event ID.
        </p>
      ) : null}

      <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <Button
          variant="primary"
          size="sm"
          loading={pendingDecision === 'keep_current'}
          disabled={pendingDecision !== null}
          onClick={() => handleDecision('keep_current')}
          className="w-full sm:w-auto"
        >
          Keep current source
        </Button>
        <Button
          variant="secondary"
          size="sm"
          loading={pendingDecision === 'switch_source'}
          disabled={pendingDecision !== null}
          onClick={() => handleDecision('switch_source')}
          className="w-full sm:w-auto"
        >
          Switch to new source
        </Button>
      </div>
    </section>
  );
}
