import { describe, expect, it } from 'vitest';
import { wedding } from '../../src/config/wedding';
import {
  cleanMessage,
  cleanName,
  hasLink,
  looksAutomated,
  messageError,
  nameError,
  passwordError,
  passwordStrength,
} from '../../src/lib/validation';

describe('guestbook validation', () => {
  it('accepts normal names and messages', () => {
    expect(nameError('أم كلثوم')).toBeNull();
    expect(nameError('علي')).toBeNull();
    expect(messageError('ألف مبروك، بارك الله لكما.')).toBeNull();
    expect(messageError('مبارك لكما!\nدامت أفراحكم...')).toBeNull();
  });

  it('enforces the same length limits as the database', () => {
    expect(nameError('ع')).toContain('قصير');
    expect(nameError('ع'.repeat(60))).toBeNull();
    expect(nameError('ع'.repeat(61))).toContain('طويل');
    expect(messageError('مب')).toContain('قصيرة');
    expect(messageError('م'.repeat(500))).toBeNull();
    expect(messageError('م'.repeat(501))).toContain('طويلة');
  });

  it('treats blank and invisible text as empty', () => {
    for (const blank of ['', '   ', '\n\n\t', '\u200B\u200F\uFEFF', ' \u200E \u2066 ']) {
      expect(nameError(blank)).toBe('اكتب اسمك من فضلك.');
      expect(messageError(blank)).toBe('اكتب رسالة التهنئة من فضلك.');
    }
  });

  it('removes hidden and control characters and folds spaces', () => {
    expect(cleanName('  عبد\u200B   الله\u0007 \n ')).toBe('عبد الله');
    expect(cleanMessage('مبارك\u202E   لكما \r\n\r\n\r\n\r\n دمتم  ')).toBe('مبارك لكما\n\nدمتم');
  });

  it('keeps six lines at most without losing words', () => {
    const lines = cleanMessage('1\n2\n3\n4\n5\n6\n7\n8').split('\n');
    expect(lines).toHaveLength(6);
    expect(lines.at(-1)).toBe('6 7 8');
  });

  it('refuses links in every common form', () => {
    for (const text of [
      'http://x.y',
      'HTTPS://a.b',
      'www.site',
      'زوروا example.com الآن',
      'bit.ly/abc',
      't.me/group',
      'موقع my-shop.dz',
    ]) {
      expect(hasLink(text), text).toBe(true);
      expect(messageError(text), text).toContain('روابط');
    }
    for (const text of ['مبروك.دمتم بخير', 'الساعة 6:30', '3.5 نجوم', 'Mr.Ali', 'ألف مبروك...'])
      expect(hasLink(text), text).toBe(false);
  });

  it('spots automated submissions', () => {
    const human = { honeypot: '', shownAt: 0, now: wedding.guestbook.minFillMs };
    expect(looksAutomated(human)).toBe(false);
    expect(looksAutomated({ ...human, now: wedding.guestbook.minFillMs - 1 })).toBe(true);
    expect(looksAutomated({ ...human, honeypot: 'http://spam' })).toBe(true);
  });
});

describe('password rules', () => {
  it('needs twelve characters and a matching confirmation', () => {
    expect(passwordError('a'.repeat(11), 'a'.repeat(11))).toContain('قصيرة');
    expect(passwordError('correct-horse-1', 'correct-horse-2')).toContain('غير متطابقتين');
    expect(passwordError('correct-horse-1', 'correct-horse-1')).toBeNull();
  });

  it('rates strength', () => {
    expect(passwordStrength('short')).toBe(0);
    expect(passwordStrength('aaaaaaaaaaaaaaaaaaaa')).toBe(0);
    expect(passwordStrength('abcdefghijkl')).toBe(1);
    expect(passwordStrength('Abcdefghijk1')).toBe(2);
    expect(passwordStrength('Wedding-Night-2026!')).toBe(3);
  });
});
