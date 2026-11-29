import { currentLanguage } from './i18n';

/** Each unit, short, in the current language: "5 MB", "5 Mo". */
function unit(value: number, name: string, display: 'short' | 'narrow' = 'narrow'): string {
  return new Intl.NumberFormat(currentLanguage().code, {
    style: 'unit',
    unit: name,
    unitDisplay: display,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatBytes(bytes: number): string {
  const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte'];
  const i = bytes > 0 ? Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024))) : 0;
  return unit(bytes / Math.pow(1024, i), units[i], 'short');
}

/** How long ago, as the two largest units: "2d 5h", "3m 10s", in the current language. */
export function formatUptime(timestamp: number | string): string {
  const ts = typeof timestamp === 'string' ? new Date(timestamp).getTime() : timestamp;
  const seconds = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (days > 0) return `${unit(days, 'day')} ${unit(hours % 24, 'hour')}`;
  if (hours > 0) return `${unit(hours, 'hour')} ${unit(minutes % 60, 'minute')}`;
  if (minutes > 0) return `${unit(minutes, 'minute')} ${unit(seconds % 60, 'second')}`;
  return unit(seconds, 'second');
}
