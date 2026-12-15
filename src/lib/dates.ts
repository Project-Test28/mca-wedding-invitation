import { wedding } from '../config/wedding';

/** Arabic words with Latin digits, everywhere. */
const LOCALE = 'ar-u-nu-latn';

export interface DateParts {
  weekday: string;
  day: string;
  month: string;
  year: string;
}

export function getDateParts(iso: string = wedding.startsAt, timeZone: string = wedding.timeZone): DateParts {
  const date = new Date(iso);
  const part = (options: Intl.DateTimeFormatOptions, type: Intl.DateTimeFormatPartTypes) =>
    new Intl.DateTimeFormat(LOCALE, { timeZone, ...options }).formatToParts(date).find((p) => p.type === type)?.value ??
    '';
  return {
    weekday: part({ weekday: 'long' }, 'weekday'),
    day: part({ day: 'numeric' }, 'day'),
    month: part({ month: 'long' }, 'month'),
    year: part({ year: 'numeric' }, 'year'),
  };
}

/** 18:30 -> { clock: '6:30', period: 'مساءً' } */
export function formatClock(time: string): { clock: string; period: string } {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return {
    clock: `${hours % 12 || 12}:${String(minutes).padStart(2, '0')}`,
    period: hours >= 12 ? 'مساءً' : 'صباحًا',
  };
}

const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 31_536_000],
  ['month', 2_592_000],
  ['week', 604_800],
  ['day', 86_400],
  ['hour', 3_600],
  ['minute', 60],
];

export function formatRelative(iso: string, now: number = Date.now()): string {
  const seconds = Math.round((Date.parse(iso) - now) / 1000);
  const format = new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });
  for (const [unit, size] of STEPS) {
    if (Math.abs(seconds) >= size) return format.format(Math.trunc(seconds / size), unit);
  }
  return 'الآن';
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone: wedding.timeZone,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));
}
