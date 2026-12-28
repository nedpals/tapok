import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ClipboardPaste, Link2 } from 'lucide-react';
import { Button, Notice, cn } from '@/ui';

const INPUT_LABEL = 'Event page or community link';

export interface LinkInputFormProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  placeholder?: string;
  autoFocus?: boolean;
  loading?: boolean;
  submitLabel?: string;
  loadingLabel?: string;
  errorMessage?: string | null;
  errorTitle?: string | null;
  className?: string;
}

export function LinkInputForm({
  id,
  value,
  onChange,
  onSubmit,
  placeholder = 'Paste an event page or community link...',
  autoFocus = false,
  loading = false,
  submitLabel = 'Look up',
  loadingLabel = 'Checking',
  errorMessage = null,
  errorTitle = null,
  className,
}: LinkInputFormProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const mountedRef = useRef(true);
  const [pasteHint, setPasteHint] = useState<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };

  const handlePaste = async () => {
    setPasteHint(null);
    const readText = navigator.clipboard?.readText;
    if (typeof readText !== 'function') {
      inputRef.current?.focus();
      setPasteHint('Paste directly into the field above.');
      return;
    }
    try {
      const text = await readText.call(navigator.clipboard);
      if (!mountedRef.current) return;
      const trimmed = text.trim();
      if (!trimmed) {
        inputRef.current?.focus();
        setPasteHint('Clipboard is empty.');
        return;
      }
      onChange(trimmed);
      inputRef.current?.focus();
    } catch {
      if (!mountedRef.current) return;
      inputRef.current?.focus();
      setPasteHint('Clipboard access unavailable. Paste into the field above.');
    }
  };

  return (
    <div className={cn('space-y-3', className)}>
      <form
        onSubmit={handleSubmit}
        className="space-y-2.5 rounded-[var(--radius-panel)] border border-line bg-canvas p-2.5 transition-colors focus-within:border-accent"
      >
        <div className="flex min-w-0 items-center gap-2 pl-1.5">
          <Link2
            className="size-4 shrink-0 text-ink-subtle"
            aria-hidden="true"
          />
          <label htmlFor={id} className="sr-only">
            {INPUT_LABEL}
          </label>
          <input
            ref={inputRef}
            id={id}
            type="text"
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoFocus={autoFocus}
            aria-invalid={Boolean(errorMessage)}
            aria-describedby={errorMessage ? `${id}-error` : undefined}
            value={value}
            onChange={(event) => {
              setPasteHint(null);
              onChange(event.target.value);
            }}
            placeholder={placeholder}
            className="min-h-11 w-full min-w-0 bg-transparent text-base text-ink placeholder:text-ink-subtle focus:outline-none"
          />
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-line pt-2.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void handlePaste()}
            className="tapok-clay-secondary min-h-10 px-3 text-ink-muted"
          >
            <ClipboardPaste
              className="size-4"
              strokeWidth={2}
              aria-hidden="true"
            />
            <span>Paste</span>
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="sm"
            loading={loading}
            className="tapok-clay-primary min-h-10 min-w-24 shrink-0"
          >
            {loading ? loadingLabel : submitLabel}
          </Button>
        </div>
      </form>

      {pasteHint ? (
        <p className="text-xs text-ink-muted">{pasteHint}</p>
      ) : null}

      {errorMessage ? (
        <div id={`${id}-error`}>
          <Notice tone="danger" title={errorTitle ?? undefined}>
            {errorMessage}
          </Notice>
        </div>
      ) : null}
    </div>
  );
}
