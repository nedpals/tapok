import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Download, ExternalLink, Upload } from 'lucide-react';
import {
  useImportBackupMutation,
  useImportOpmlMutation,
  useReader,
  useReaderSnapshot,
  useUpdateSettingsMutation,
  type ThemePreference,
} from '@/features/reader';
import { downloadTextFile } from '@/lib/format';
import {
  Button,
  Notice,
  OfflineBadge,
  SegmentedTabs,
  SubpageHeader,
  TextField,
} from '@/ui';
import {
  deriveBackupNoticeState,
  deriveOpmlNoticeState,
} from '../settingsNoticeState';

export interface SettingsPageProps {
  from: 'following' | 'saved';
  onNavigateBack: () => void;
}

const THEME_OPTIONS: Array<{ value: ThemePreference; label: string }> = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

const IMPORT_MODE_OPTIONS: Array<{ value: 'merge' | 'replace'; label: string }> = [
  { value: 'merge', label: 'Merge' },
  { value: 'replace', label: 'Replace' },
];

function readFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('Could not read file.'));
    reader.readAsText(file);
  });
}

export function SettingsPage({ from, onNavigateBack }: SettingsPageProps) {
  const { theme, setTheme, isOnline, exportBackup, exportOpml } = useReader();
  const snapshot = useReaderSnapshot();
  const updateSettingsMutation = useUpdateSettingsMutation();
  const importBackupMutation = useImportBackupMutation();
  const importOpmlMutation = useImportOpmlMutation();

  const [proxyInput, setProxyInput] = useState(
    snapshot.settings.proxyBaseUrl ?? '',
  );
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [exportSummary, setExportSummary] = useState<string | null>(null);
  const [opmlExportSummary, setOpmlExportSummary] = useState<string | null>(
    null,
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const opmlFileInputRef = useRef<HTMLInputElement | null>(null);

  const { reset: resetUpdateSettings } = updateSettingsMutation;

  useEffect(() => {
    setProxyInput(snapshot.settings.proxyBaseUrl ?? '');
  }, [snapshot.settings.proxyBaseUrl]);

  const handleSaveProxy = () => {
    const trimmed = proxyInput.trim();
    updateSettingsMutation.mutate({
      proxyBaseUrl: trimmed.length > 0 ? trimmed : null,
    });
  };

  const handleExport = () => {
    importBackupMutation.reset();
    const backup = exportBackup();
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      JSON.stringify(backup, null, 2),
      `tapok-backup-${dateStamp}.json`,
      'application/json',
    );
    setExportSummary(
      `Exported ${backup.events.length} events and ${backup.feeds.length} feeds.`,
    );
  };

  const handleImportFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setExportSummary(null);
    const raw = await readFileText(file);
    importBackupMutation.mutate({ raw, mode: importMode });
  };

  const handleExportOpml = () => {
    importOpmlMutation.reset();
    const xml = exportOpml();
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      xml,
      `tapok-feeds-${dateStamp}.opml`,
      'text/x-opml;charset=utf-8',
    );
    const feedCount = snapshot.feeds.length;
    setOpmlExportSummary(
      `Exported ${feedCount} followed ${feedCount === 1 ? 'feed' : 'feeds'} to OPML.`,
    );
  };

  const handleImportOpmlFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setOpmlExportSummary(null);
    const raw = await readFileText(file);
    importOpmlMutation.mutate(raw);
  };

  const backupNotice = deriveBackupNoticeState({
    importState: {
      isError: importBackupMutation.isError,
      errorMessage: importBackupMutation.error?.message ?? null,
      isSuccess: importBackupMutation.isSuccess,
      data: importBackupMutation.data ?? null,
      variables: importBackupMutation.variables ?? null,
    },
    exportSummary,
  });

  const opmlNotice = deriveOpmlNoticeState({
    importState: {
      isError: importOpmlMutation.isError,
      errorMessage: importOpmlMutation.error?.message ?? null,
      isSuccess: importOpmlMutation.isSuccess,
      data: importOpmlMutation.data ?? null,
      variables: importOpmlMutation.variables ?? null,
    },
    exportSummary: opmlExportSummary,
  });

  const backLabel = from === 'saved' ? 'My Events' : 'Discover';

  return (
    <div>
      <SubpageHeader backLabel={backLabel} onBack={onNavigateBack}>
        {!isOnline ? <OfflineBadge /> : null}
      </SubpageHeader>

      <div className="mx-auto w-full space-y-6 px-4 py-6 md:max-w-[760px] md:px-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-[-0.025em] text-ink">
            Settings and backup
          </h1>
          <p className="text-[15px] leading-6 text-ink-muted">
            Appearance, local JSON backups, and retrieval proxy settings.
          </p>
        </div>

        {/* Theme */}
        <section className="space-y-3 border-t border-line pt-6">
          <h2 className="text-base font-semibold text-ink">Theme</h2>
          <SegmentedTabs
            aria-label="Theme preference"
            value={theme}
            onValueChange={setTheme}
            options={THEME_OPTIONS}
          />
        </section>

        {/* Backup */}
        <section className="space-y-4 border-t border-line pt-6">
          <div className="space-y-3">
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-ink">Local backup</h2>
              <p className="text-sm leading-5 text-ink-muted">
                Export your saved events, followed feeds, and history as a JSON
                file, or restore a previous backup onto this device.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-medium text-ink-muted">
                Import mode
              </span>
              <SegmentedTabs
                aria-label="Backup import mode"
                size="sm"
                value={importMode}
                onValueChange={setImportMode}
                options={IMPORT_MODE_OPTIONS}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={handleExport}
                className="min-h-10"
              >
                <Download
                  className="size-4 text-ink-muted"
                  aria-hidden="true"
                />
                <span>Export JSON</span>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                loading={importBackupMutation.isPending}
                onClick={() => fileInputRef.current?.click()}
                className="min-h-10"
              >
                {!importBackupMutation.isPending ? (
                  <Upload
                    className="size-4 text-ink-muted"
                    aria-hidden="true"
                  />
                ) : null}
                <span>Import JSON</span>
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                tabIndex={-1}
                className="sr-only"
                onChange={(e) => void handleImportFile(e)}
                aria-label="Import backup JSON file"
              />
            </div>
            {backupNotice.kind !== 'idle' ? (
              <Notice
                tone={backupNotice.kind === 'error' ? 'danger' : 'info'}
              >
                {backupNotice.message}
              </Notice>
            ) : null}
          </div>

          <div className="space-y-3 border-t border-line pt-4">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-ink">
                Feed subscriptions (OPML)
              </h3>
              <p className="text-sm leading-5 text-ink-muted">
                Move your followed community feeds between Tapok and other feed
                readers using OPML 2.0.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button
                variant="secondary"
                size="sm"
                onClick={handleExportOpml}
                className="min-h-10"
              >
                <Download
                  className="size-4 text-ink-muted"
                  aria-hidden="true"
                />
                <span>Export OPML</span>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                loading={importOpmlMutation.isPending}
                onClick={() => opmlFileInputRef.current?.click()}
                className="min-h-10"
              >
                {!importOpmlMutation.isPending ? (
                  <Upload
                    className="size-4 text-ink-muted"
                    aria-hidden="true"
                  />
                ) : null}
                <span>Import OPML</span>
              </Button>
              <input
                ref={opmlFileInputRef}
                type="file"
                accept=".opml,.xml,text/xml,application/xml,text/x-opml"
                tabIndex={-1}
                className="sr-only"
                onChange={(e) => void handleImportOpmlFile(e)}
                aria-label="Import OPML subscriptions file"
              />
            </div>
            {opmlNotice.kind !== 'idle' ? (
              <Notice tone={opmlNotice.kind === 'error' ? 'danger' : 'info'}>
                {opmlNotice.message}
              </Notice>
            ) : null}
          </div>
        </section>

        {/* Proxy URL */}
        <section className="space-y-3 border-t border-line pt-6">
          <div className="flex flex-col gap-3">
            <TextField
              label="Custom retrieval proxy URL"
              description="Leave blank to use this app's same-origin /api endpoints."
              type="url"
              inputMode="url"
              value={proxyInput}
              onChange={(e) => {
                setProxyInput(e.target.value);
                resetUpdateSettings();
              }}
              placeholder="https://proxy.example.com"
            />
            <div>
              <Button
                variant="secondary"
                size="sm"
                loading={updateSettingsMutation.isPending}
                onClick={handleSaveProxy}
                className="min-h-10"
              >
                {updateSettingsMutation.isSuccess ? 'Saved' : 'Save'}
              </Button>
            </div>
            {updateSettingsMutation.isError ? (
              <Notice tone="danger">
                {updateSettingsMutation.error.message ||
                  'Could not save proxy settings.'}
              </Notice>
            ) : null}
          </div>
        </section>

        {/* About */}
        <section className="space-y-2 border-t border-line pt-6">
          <h2 className="text-base font-semibold text-ink">
            About and service continuity
          </h2>
          <p className="text-sm leading-6 text-ink-muted">
            Saved events and followed feeds stay in this browser's IndexedDB
            with no account required.
          </p>
          <p className="text-sm leading-6 text-ink-muted">
            Export everything anytime as JSON or OPML, or point Tapok at any
            compatible self-hosted retrieval proxy above.
          </p>
          <p className="text-sm leading-6 text-ink-muted">
            Built on the open{' '}
            <a
              href="https://openajang.nedpals.xyz"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 font-medium text-accent-text underline hover:text-accent-hover"
            >
              <span>OpenAjang</span>
              <ExternalLink className="size-4" strokeWidth={2} aria-hidden="true" />
            </a>{' '}
            standard (Apache-2.0 tooling, CC BY 4.0 specification), so organizer
            websites and your saved schedule keep working even if this host goes
            away.
          </p>
        </section>
      </div>
    </div>
  );
}
