export interface Remaining {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  done: boolean;
}

/** Rounds up, so the display reaches zero exactly at the target and never goes negative. */
export function getRemaining(target: number, now: number): Remaining {
  const total = Math.max(0, Math.ceil((target - now) / 1000));
  return {
    days: Math.floor(total / 86_400),
    hours: Math.floor((total % 86_400) / 3_600),
    minutes: Math.floor((total % 3_600) / 60),
    seconds: total % 60,
    done: total === 0,
  };
}

/** Milliseconds until the displayed second changes: re-measured every tick, so it cannot drift. */
export function msToNextTick(target: number, now: number): number {
  const left = target - now;
  if (left <= 0) return 0;
  return left % 1000 || 1000;
}

/** Arabic counted nouns: 1 يوم، 2 يومان، 3-10 أيام، 11+ يومًا. */
export function describeRemaining(r: Remaining): string {
  const count = (n: number, [one, two, few, many]: [string, string, string, string]) =>
    n === 1 ? one : n === 2 ? two : n % 100 >= 3 && n % 100 <= 10 ? `${n} ${few}` : `${n} ${many}`;
  const parts = [
    r.days && count(r.days, ['يوم واحد', 'يومان', 'أيام', 'يومًا']),
    r.hours && count(r.hours, ['ساعة واحدة', 'ساعتان', 'ساعات', 'ساعة']),
    r.minutes && count(r.minutes, ['دقيقة واحدة', 'دقيقتان', 'دقائق', 'دقيقة']),
  ].filter(Boolean);
  return parts.length ? `المتبقي على الحفل: ${parts.join(' و')}` : 'المتبقي على الحفل أقل من دقيقة';
}
