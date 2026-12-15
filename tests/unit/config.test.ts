import { describe, expect, it } from 'vitest';
import { validateWedding, wedding } from '../../src/config/wedding';
import { formatRelative, getDateParts } from '../../src/lib/dates';
import { coordinates, mapLinks } from '../../src/lib/maps';

/** Copied from the owner's text, marks and spaces included. Never retype it. */
const VERSE =
  '﴿ وَمِنْ آيَاتِهِ أَنْ خَلَقَ لَكُم مِّنْ أَنفُسِكُمْ أَزْوَاجًا لِّتَسْكُنُوا إِلَيْهَا وَجَعَلَ بَيْنَكُم مَّوَدَّةً وَرَحْمَةً ۚ إِنَّ فِي ذَٰلِكَ لَآيَاتٍ لِّقَوْمٍ يَتَفَكَّرُونَ﴾';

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
    expect(new Date(wedding.startsAt).toISOString()).toBe('2026-12-24T12:00:00.000Z');
  });

  it('starts at 13:00 everywhere: countdown, first programme item and link preview', () => {
    expect(wedding.startsAt).toBe('2026-12-24T13:00:00+01:00');
    expect(wedding.program[0]!.time).toBe('13:00');
    expect(wedding.seo.description).toContain('من الساعة 13:00');
    expect(JSON.stringify(wedding)).not.toMatch(/18:00|6:00|مساءً/);
  });

  it('has exactly the three approved programme items', () => {
    expect(wedding.program.map(({ time, title, note }) => [time, title, note])).toEqual([
      ['13:00', 'وصول المعازيم', 'نستقبلكم بالترحاب والمحبة'],
      ['15:00', 'وصول العروس', 'لحظةٌ تتزيّن بالورود'],
      ['17:00', 'مأدبة العشاء', 'نتشارك المائدة في أجواء عائلية دافئة'],
    ]);
  });

  it('keeps the map links exact', () => {
    expect(mapLinks.original).toBe('https://maps.app.goo.gl/ozzwxnNdPbkCnXZH6');
    expect(mapLinks.directions).toBe('https://www.google.com/maps/dir/?api=1&destination=35.675354,4.038839');
    expect(mapLinks.embed).toBe('https://maps.google.com/maps?q=35.675354,4.038839&z=16&output=embed');
    expect(coordinates).toBe('35.675354, 4.038839');
  });
});

describe('dates', () => {
  it('formats relative times in Arabic', () => {
    const now = Date.parse('2026-12-20T12:00:00Z');
    expect(formatRelative('2026-12-20T11:59:40Z', now)).toBe('الآن');
    expect(formatRelative('2026-12-20T11:50:00Z', now)).toMatch(/10 دقائق/);
    expect(formatRelative('2026-12-19T12:00:00Z', now)).toBe('أمس');
  });
});
