export function TapokMark({ className = 'size-6' }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="16" className="fill-accent" />
      <rect
        x="14"
        y="16"
        width="36"
        height="34"
        rx="6"
        className="stroke-accent-ink"
        strokeWidth="4"
      />
      <line
        x1="14"
        y1="26"
        x2="50"
        y2="26"
        className="stroke-accent-ink"
        strokeWidth="4"
      />
      <line
        x1="24"
        y1="12"
        x2="24"
        y2="20"
        className="stroke-accent-ink"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <line
        x1="40"
        y1="12"
        x2="40"
        y2="20"
        className="stroke-accent-ink"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <circle cx="26" cy="36" r="3" className="fill-accent-ink" />
      <circle cx="38" cy="36" r="3" className="fill-accent-border" />
    </svg>
  );
}
