import { describe, expect, it } from 'vitest';
import { wedding } from '../../src/config/wedding';
import { describeRemaining, getRemaining, msToNextTick } from '../../src/lib/countdown';

const target = Date.parse(wedding.startsAt);
const before = (ms: number) => getRemaining(target, target - ms);

describe('countdown', () => {
  it('splits the remaining time into units', () => {
    const ms = ((9 * 24 + 3) * 3600 + 42 * 60 + 5) * 1000;
    expect(before(ms)).toEqual({ days: 9, hours: 3, minutes: 42, seconds: 5, done: false });
  });

  it('is exact around second boundaries', () => {
    expect(before(60_000)).toMatchObject({ minutes: 1, seconds: 0 });
    expect(before(59_999)).toMatchObject({ minutes: 1, seconds: 0 });
    expect(before(59_000)).toMatchObject({ minutes: 0, seconds: 59 });
    expect(before(1)).toMatchObject({ seconds: 1, done: false });
  });

  it('shows zeros at the target and never goes negative', () => {
    const zero = { days: 0, hours: 0, minutes: 0, seconds: 0, done: true };
    expect(before(0)).toEqual(zero);
    expect(before(-1)).toEqual(zero);
    expect(before(-86_400_000 * 400)).toEqual(zero);
  });

  it('waits exactly until the displayed second changes', () => {
    expect(msToNextTick(target, target - 2_300)).toBe(300);
    expect(msToNextTick(target, target - 2_000)).toBe(1000);
    expect(msToNextTick(target, target)).toBe(0);
    expect(msToNextTick(target, target + 5)).toBe(0);
    for (const left of [1, 999, 1000, 1001, 86_399_123]) {
      const now = target - left;
      const wait = msToNextTick(target, now);
      expect(getRemaining(target, now)).not.toEqual(getRemaining(target, now + wait));
      if (wait > 1) expect(getRemaining(target, now)).toEqual(getRemaining(target, now + wait - 1));
    }
  });

  it('describes the time in correct Arabic', () => {
    const say = (days: number, hours: number, minutes: number) =>
      describeRemaining({ days, hours, minutes, seconds: 0, done: false });
    expect(say(1, 2, 3)).toBe('المتبقي على الحفل: يوم واحد وساعتان و3 دقائق');
    expect(say(11, 0, 45)).toBe('المتبقي على الحفل: 11 يومًا و45 دقيقة');
    expect(say(0, 0, 0)).toContain('أقل من دقيقة');
  });
});
