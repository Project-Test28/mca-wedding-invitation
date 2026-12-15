import { describe, expect, it } from 'vitest';
import { validateWedding, wedding } from '../../src/config/wedding';
import { formatClock, formatRelative, getDateParts } from '../../src/lib/dates';
import { coordinates, mapLinks } from '../../src/lib/maps';

/** Copied from the approved specification. Never retype it. */
const VERSE = '﴿وَمِنْ آيَاتِهِ أَنْ خَلَقَ لَكُم مِّنْ أَنفُسِكُمْ أَزْوَاجًا لِّتَسْكُنُوا إِلَيْهَا وَجَعَلَ بَيْنَكُم مَّوَدَّةً وَرَحْمَةً﴾';

describe('wedding config', () => {
  it('is valid', () => expect(validateWedding(wedding)).toEqual([]));

  it('reports mistakes in Arabic instead of building a broken site', () => {
    const broken = structuredClone(wedding);
    broken.groomName = ' ';
    broken.startsAt = '24/12/2026';
    broken.program[0]!.time = '6pm';
    broken.guestbook.messageMax = 900;
    expect(validateWedding(broken)).toHaveLength(4);
  });

  it('shows the exact names the owner approved', () => {
    expect(wedding.groomName).toBe('عبد الله كلكولي');
    expect(wedding.brideDisplay).toBe('الاسم سرّ من أسرار الدولة');
  });

  it('quotes the approved verse letter for letter', () => {
    expect(wedding.texts.verse).toBe(VERSE);
    expect(wedding.texts.verseSource).toBe('الروم: 21');
  });

  it('falls on Thursday 24 December 2026 in Algiers', () => {
    expect(getDateParts()).toEqual({ weekday: 'الخميس', day: '24', month: 'ديسمبر', year: '2026' });
    expect(new Date(wedding.startsAt).toISOString()).toBe('2026-12-24T17:00:00.000Z');
  });

  it('keeps the map links exact', () => {
    expect(mapLinks.original).toBe('https://maps.app.goo.gl/ozzwxnNdPbkCnXZH6');
    expect(mapLinks.directions).toBe('https://www.google.com/maps/dir/?api=1&destination=35.675354,4.038839');
    expect(mapLinks.embed).toBe('https://maps.google.com/maps?q=35.675354,4.038839&z=16&output=embed');
    expect(coordinates).toBe('35.675354, 4.038839');
  });
});

describe('dates', () => {
  it('formats clock times with Latin digits', () => {
    expect(formatClock('18:00')).toEqual({ clock: '6:00', period: 'مساءً' });
    expect(formatClock('19:30')).toEqual({ clock: '7:30', period: 'مساءً' });
    expect(formatClock('00:05')).toEqual({ clock: '12:05', period: 'صباحًا' });
  });

  it('formats relative times in Arabic', () => {
    const now = Date.parse('2026-12-20T12:00:00Z');
    expect(formatRelative('2026-12-20T11:59:40Z', now)).toBe('الآن');
    expect(formatRelative('2026-12-20T11:50:00Z', now)).toMatch(/10 دقائق/);
    expect(formatRelative('2026-12-19T12:00:00Z', now)).toBe('أمس');
  });
});
