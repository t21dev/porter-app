import { cn } from '@/lib/utils';

/** An on/off switch for a setting whose heading has the id `labelledBy`. */
export function Switch({
  on,
  labelledBy,
  onToggle,
  disabled = false,
}: {
  on: boolean;
  labelledBy: string;
  onToggle: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-labelledby={labelledBy}
      onClick={onToggle}
      disabled={disabled}
      className={cn(
        'relative mt-0.5 h-5 w-9 shrink-0 rounded-full border transition-colors duration-200 ease-out',
        'focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring/50',
        'disabled:cursor-not-allowed disabled:opacity-50',
        on ? 'border-foreground/60 bg-foreground/80' : 'border-border bg-elevated'
      )}
    >
      <span
        className={cn(
          'absolute left-0.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full transition-transform duration-200 ease-out',
          on ? 'translate-x-4 bg-background' : 'translate-x-0 bg-muted-foreground'
        )}
      />
    </button>
  );
}
