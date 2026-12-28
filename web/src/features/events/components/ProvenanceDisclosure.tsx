import { ExternalLink } from 'lucide-react';
import type { SavedEventRecord } from '@/features/reader/types';
import { Badge, Disclosure } from '@/ui';
import {
  formatDateTime,
  formatHttpStatus,
  formatTrustSummary,
  isSafeHttpUrl,
} from '@/lib/format';
import { deriveSourceAttribution } from '../sourceAttribution';
import {
  formatProvenanceMethodLabel,
  formatProvenanceRoleLabel,
  parseEventProvenanceExtension,
  type ParsedProvenanceExtension,
} from '../provenanceExtension';

export interface DisclosedProvenanceSectionProps {
  disclosed: ParsedProvenanceExtension;
  publisherName?: string | null;
}

export function DisclosedProvenanceSection({
  disclosed,
  publisherName,
}: DisclosedProvenanceSectionProps) {
  return (
    <div
      aria-label="Publisher-disclosed provenance"
      className="space-y-2.5 border-t border-line pt-3"
    >
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-xs font-semibold text-ink">
            Publisher-disclosed provenance
          </h3>
          <Badge tone="neutral">
            {formatProvenanceMethodLabel(disclosed.method)}
          </Badge>
          <Badge tone="warning">Unverified self-assertion</Badge>
        </div>
        <p className="text-xs text-ink-muted">
          Self-asserted by {publisherName || 'the serving publisher'}; does not
          verify organizer authorization or link this listing to the event page.
        </p>
      </div>

      {disclosed.note ? (
        <p className="text-xs leading-5 text-ink">{disclosed.note}</p>
      ) : null}

      {disclosed.conflictedFields.length > 0 ? (
        <div className="space-y-1">
          <p className="text-xs font-medium text-warning">
            Disclosed field disagreements
          </p>
          <div className="flex flex-wrap gap-1.5">
            {disclosed.conflictedFields.map((field) => (
              <span
                key={field}
                className="rounded border border-warning-border bg-warning-soft px-1.5 py-0.5 font-mono text-xs text-warning"
              >
                {field}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {disclosed.sources.length > 0 ? (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-ink-subtle">
            Disclosed upstream sources
          </p>
          <ul className="space-y-2">
            {disclosed.sources.map((src) => {
              const roleLabel = formatProvenanceRoleLabel(src.role);
              const safeUrl = isSafeHttpUrl(src.url) ? src.url : null;
              return (
                <li
                  key={src.url}
                  className="space-y-0.5 rounded-[var(--radius-control)] border border-line bg-canvas p-2 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    {roleLabel ? (
                      <Badge
                        tone={
                          src.role === 'conflicting' ? 'warning' : 'neutral'
                        }
                      >
                        {roleLabel}
                      </Badge>
                    ) : null}
                    {src.format ? (
                      <span className="font-mono text-ink-muted">
                        {src.format}
                      </span>
                    ) : null}
                  </div>
                  {safeUrl ? (
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 break-all font-mono text-xs text-accent-text underline transition-colors duration-150 hover:text-accent-hover"
                    >
                      <span>{safeUrl}</span>
                      <ExternalLink
                        className="size-3.5 shrink-0"
                        aria-hidden="true"
                      />
                    </a>
                  ) : (
                    <span className="break-all font-mono text-xs text-ink">
                      {src.url}
                    </span>
                  )}
                  {src.upstreamModifiedAt ? (
                    <p className="tabular text-ink-subtle">
                      Upstream modified {formatDateTime(src.upstreamModifiedAt)}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {disclosed.convertedBy ? (
        <p className="text-xs text-ink-subtle">
          Converted by{' '}
          <span className="font-mono text-ink-muted">
            {disclosed.convertedBy}
          </span>
        </p>
      ) : null}
    </div>
  );
}

export interface ProvenanceMetadataGridProps {
  record: SavedEventRecord;
}

export function ProvenanceMetadataGrid({ record }: ProvenanceMetadataGridProps) {
  const { sourceBinding, feedProvenance } = record;
  const attribution = deriveSourceAttribution(record);
  const publisherName = record.event.publisher?.name?.trim() || null;
  const publisherUrl = isSafeHttpUrl(record.event.publisher?.url)
    ? record.event.publisher.url
    : null;

  return (
    <dl className="grid gap-y-2.5 sm:grid-cols-2 sm:gap-x-6">
      <div className="min-w-0 space-y-0.5">
        <dt className="text-xs font-medium text-ink-subtle">Source type</dt>
        <dd className="text-xs text-ink">
          {attribution.typeLabel}
          {attribution.sourcePlatform
            ? ` (${attribution.sourcePlatform})`
            : ''}
        </dd>
      </div>
      <div className="min-w-0 space-y-0.5">
        <dt className="text-xs font-medium text-ink-subtle">Publisher</dt>
        <dd className={publisherName ? 'text-xs text-ink' : 'text-xs text-ink-muted'}>
          {publisherName ? (
            publisherUrl ? (
              <a
                href={publisherUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-accent-text underline transition-colors duration-150 hover:text-accent-hover"
              >
                <span>{publisherName}</span>
                <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
              </a>
            ) : (
              publisherName
            )
          ) : (
            'Not specified'
          )}
        </dd>
      </div>
      <div className="min-w-0 space-y-0.5 sm:col-span-2">
        <dt className="text-xs font-medium text-ink-subtle">Document URL</dt>
        <dd className="break-all font-mono text-xs text-ink">
          {sourceBinding.documentUrl}
        </dd>
      </div>
      <div className="min-w-0 space-y-0.5 sm:col-span-2">
        <dt className="text-xs font-medium text-ink-subtle">Declared Event URL</dt>
        <dd className="break-all font-mono text-xs text-ink">
          {sourceBinding.declaredEventUrl}
        </dd>
      </div>
      {feedProvenance ? (
        <div className="min-w-0 space-y-0.5 sm:col-span-2">
          <dt className="text-xs font-medium text-ink-subtle">Discovery Feed</dt>
          <dd className="break-all text-xs text-ink">
            {feedProvenance.feedTitle}{' '}
            <span className="font-mono text-ink-muted">
              ({feedProvenance.feedUrl})
            </span>{' '}
            ·{' '}
            {feedProvenance.feedRole === 'publisher'
              ? 'Publisher feed'
              : feedProvenance.feedRole === 'directory'
                ? 'Directory feed'
                : 'Feed'}{' '}
            · Entry updated {formatDateTime(feedProvenance.entryUpdated)}
            {feedProvenance.entryIdStatus === 'unverified'
              ? ' · Entry ID authority unverified'
              : ''}
          </dd>
        </div>
      ) : null}
      <div className="min-w-0 space-y-0.5 sm:col-span-2">
        <dt className="text-xs font-medium text-ink-subtle">Effective Event ID</dt>
        <dd className="tabular break-all font-mono text-xs text-ink">
          {record.id}
        </dd>
      </div>
    </dl>
  );
}

export interface ProvenanceDisclosureProps {
  record: SavedEventRecord;
  disclosedProvenance?: ParsedProvenanceExtension | null;
}

export function ProvenanceDisclosure({
  record,
  disclosedProvenance,
}: ProvenanceDisclosureProps) {
  const { sourceBinding, refreshState } = record;
  const disclosed =
    disclosedProvenance !== undefined
      ? disclosedProvenance
      : parseEventProvenanceExtension(record.event);
  const trust = formatTrustSummary(
    sourceBinding.trustLabel,
    sourceBinding.declaredEventUrl,
    sourceBinding.documentUrl,
  );

  return (
    <Disclosure
      title="Source & provenance"
      defaultOpen={false}
      className="border border-line bg-rail/60 px-3.5 py-1"
      triggerClassName="py-2.5 text-[13px] font-medium text-ink"
      panelClassName="pl-0 pr-0 pb-3.5 pt-2"
    >
      <div className="space-y-4 border-t border-line pt-3 text-[13px]">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              tone={sourceBinding.trustLabel === 'source_linked' ? 'positive' : 'warning'}
            >
              {trust.heading}
            </Badge>
            <span className="text-xs text-ink-muted">{trust.detail}</span>
          </div>
          {sourceBinding.relationshipWarnings.length > 0 ? (
            <ul className="list-disc space-y-1 pl-5 text-xs text-warning">
              {sourceBinding.relationshipWarnings.map((warning, idx) => (
                <li key={idx}>{warning}</li>
              ))}
            </ul>
          ) : null}
        </div>

        <ProvenanceMetadataGrid record={record} />

        {disclosed ? (
          <DisclosedProvenanceSection
            disclosed={disclosed}
            publisherName={record.event.publisher?.name}
          />
        ) : null}

        <div className="space-y-2 border-t border-line pt-3">
          <h3 className="text-xs font-semibold text-ink">Refresh diagnostics</h3>
          <dl className="grid gap-y-2 sm:grid-cols-2 sm:gap-x-6">
            <div className="min-w-0 space-y-0.5">
              <dt className="text-xs text-ink-subtle">Last HTTP status</dt>
              <dd className="tabular font-mono text-xs text-ink">
                {formatHttpStatus(refreshState.lastHttpStatus)}
              </dd>
            </div>
            <div className="min-w-0 space-y-0.5">
              <dt className="text-xs text-ink-subtle">Last attempt</dt>
              <dd className="tabular font-mono text-xs text-ink">
                {formatDateTime(refreshState.lastAttemptAt)}
              </dd>
            </div>
            <div className="min-w-0 space-y-0.5 sm:col-span-2">
              <dt className="text-xs text-ink-subtle">ETag</dt>
              <dd className="break-all font-mono text-xs text-ink">
                {sourceBinding.validators.etag ?? 'Not provided'}
              </dd>
            </div>
            <div className="min-w-0 space-y-0.5 sm:col-span-2">
              <dt className="text-xs text-ink-subtle">Last-Modified</dt>
              <dd className="break-all font-mono text-xs text-ink">
                {sourceBinding.validators.lastModified ?? 'Not provided'}
              </dd>
            </div>
          </dl>

          {sourceBinding.redirectHistory.length > 0 ? (
            <div className="space-y-1 pt-1">
              <p className="text-xs text-ink-subtle">Redirect chain</p>
              <ol className="list-decimal space-y-0.5 pl-5 font-mono text-xs text-ink">
                {sourceBinding.redirectHistory.map((hop, idx) => (
                  <li key={`${hop}-${idx}`} className="break-all">
                    {hop}
                  </li>
                ))}
              </ol>
            </div>
          ) : null}

          {refreshState.lastError ? (
            <p className="text-xs text-warning">Last error: {refreshState.lastError}</p>
          ) : null}
        </div>

        {record.validationWarnings.length > 0 ? (
          <div className="space-y-1.5 border-t border-line pt-3">
            <h3 className="text-xs font-semibold text-ink">Validation warnings</h3>
            <ul className="list-disc space-y-1 pl-5 text-xs text-warning">
              {record.validationWarnings.map((warning, idx) => (
                <li key={`${warning.code}-${idx}`}>
                  <span className="font-mono">{warning.path || warning.code}</span>:{' '}
                  {warning.message}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {record.sourceHistory.length > 0 ? (
          <div className="space-y-1.5 border-t border-line pt-3">
            <h3 className="text-xs font-semibold text-ink">Source switch history</h3>
            <ul className="space-y-2 text-xs text-ink-muted">
              {record.sourceHistory.map((entry, idx) => (
                <li
                  key={`${entry.switchedAt}-${idx}`}
                  className="space-y-1 rounded-[var(--radius-control)] border border-line bg-canvas p-2.5"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                    <span className="font-medium text-ink">{entry.reason}</span>
                    <span className="tabular font-mono text-xs text-ink-subtle">
                      {formatDateTime(entry.switchedAt)}
                    </span>
                  </div>
                  <div className="space-y-0.5 font-mono text-xs">
                    <p className="break-all text-ink-subtle">
                      <span className="font-sans text-ink-muted">From </span>
                      {entry.fromDocumentUrl}
                    </p>
                    <p className="break-all text-ink">
                      <span className="font-sans text-ink-muted">To </span>
                      {entry.toDocumentUrl}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {record.revisions.length > 0 ? (
          <div className="space-y-1.5 border-t border-line pt-3">
            <h3 className="text-xs font-semibold text-ink">Local revision log</h3>
            <ul className="space-y-2 text-xs text-ink-muted">
              {[...record.revisions].reverse().map((rev) => (
                <li
                  key={rev.id}
                  className="rounded-[var(--radius-control)] border border-line bg-canvas p-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-ink">
                      {rev.impact === 'high-impact'
                        ? 'High-impact change'
                        : rev.impact === 'important'
                          ? 'Important change'
                          : 'Minor update'}
                    </span>
                    <span className="tabular font-mono text-xs text-ink-subtle">
                      {formatDateTime(rev.detectedAt)}
                    </span>
                  </div>
                  {rev.changeHighlights.length > 0 ? (
                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-ink-muted">
                      {rev.changeHighlights.map((line, i) => (
                        <li key={i}>{line}</li>
                      ))}
                    </ul>
                  ) : rev.changedFields.length > 0 ? (
                    <p className="mt-1 font-mono text-xs text-ink-subtle">
                      {rev.changedFields.join(', ')}
                    </p>
                  ) : null}
                  {rev.staleUpdatedAt ? (
                    <p className="mt-1 text-warning">
                      Document content changed without advancing updated_at.
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </Disclosure>
  );
}
