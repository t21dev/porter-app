import { ArrowRight, ShieldAlert } from 'lucide-react';
import type { Port } from '@/types/api';
import { cn } from '@/lib/utils';
import { t } from '@/lib/i18n';

/** Medium and high ports reachable beyond this machine, riskiest first. */
export function flaggedPorts(ports: Port[]): Port[] {
  return ports
    .filter((p) => p.advice && p.advice.exposure !== 'local' && (p.advice.risk === 'high' || p.advice.risk === 'medium'))
    .sort((a, b) => Number(b.advice!.risk === 'high') - Number(a.advice!.risk === 'high') || a.port - b.port);
}

/**
 * Shown under the stats while anything medium or high is reachable from the
 * network (DESIGN.md, Exposure banner). Review opens the Exposed view.
 */
export function ExposureBanner({ ports, onReview }: { ports: Port[]; onReview: () => void }) {
  const flagged = flaggedPorts(ports);
  if (flagged.length === 0) return null;
  const high = flagged.filter((p) => p.advice!.risk === 'high').length;
  const medium = flagged.length - high;
  const worst = flagged[0];
  const name = worst.advice!.service ? t(worst.advice!.service) : t('Port {port}', { port: worst.port });
  const isHigh = high > 0;
  // Whole sentences for each mix of counts, so no language has to join pieces.
  const summary =
    flagged.length === 1
      ? t('It needs a look.')
      : high > 0 && medium > 0
        ? t('{count} ports need a look: {high} high, {medium} medium.', { count: flagged.length, high, medium })
        : high > 0
          ? t('{count} ports need a look: {high} high.', { count: flagged.length, high })
          : t('{count} ports need a look: {medium} medium.', { count: flagged.length, medium });

  return (
    <div
      role="status"
      className={cn(
        'reveal flex items-center gap-3 rounded-lg border px-3.5 py-2.5 text-[13px]',
        isHigh ? 'border-destructive/20 bg-destructive/6' : 'border-occupied/20 bg-occupied/6'
      )}
    >
      <ShieldAlert className={cn('h-4 w-4 shrink-0', isHigh ? 'text-destructive' : 'text-occupied')} strokeWidth={1.75} />
      {/* Two lines at most, so longer languages keep the counts instead of cutting them off. */}
      <p className="min-w-0 flex-1 line-clamp-2">
        <span className="font-medium text-foreground">{t('{name} is open to the network.', { name })}</span>{' '}
        <span className="text-muted-foreground">{summary}</span>
      </p>
      <button
        type="button"
        onClick={onReview}
        className={cn(
          'flex h-7 shrink-0 items-center gap-1 rounded-md px-2 text-[12.5px] font-medium transition-colors duration-150 focus-visible:outline-hidden focus-visible:ring-2',
          isHigh
            ? 'text-destructive hover:bg-destructive/10 focus-visible:ring-destructive/40'
            : 'text-occupied hover:bg-occupied/10 focus-visible:ring-occupied/40'
        )}
      >
        {t('Review')}
        <ArrowRight className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
