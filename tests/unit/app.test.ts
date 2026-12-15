import { describe, expect, it } from 'vitest';
import { matchRoute } from '../../src/app/router';
import { cubicBezier } from '../../src/components/splash/burst-engine';
import { passwordChangeMessage, signInMessage } from '../../src/lib/auth';
import { readSupabaseEnv } from '../../src/lib/env';
import { submitErrorMessage } from '../../src/lib/guestbook';

describe('routes', () => {
  const base = '/mca-wedding-invitation/';
  it.each([
    ['/mca-wedding-invitation/', 'invitation'],
    ['/mca-wedding-invitation', 'invitation'],
    ['/mca-wedding-invitation/admin', 'admin'],
    ['/mca-wedding-invitation/admin/', 'admin'],
    ['/mca-wedding-invitation/admin/set-password/', 'set-password'],
    ['/mca-wedding-invitation/nope', 'not-found'],
    ['/mca-wedding-invitation-2/', 'not-found'],
  ])('%s -> %s', (path, route) => expect(matchRoute(path, base)).toBe(route));
  it('works on a custom domain', () => expect(matchRoute('/admin', '/')).toBe('admin'));
});

describe('environment', () => {
  it('accepts only a project address with a publishable key', () => {
    expect(readSupabaseEnv('https://abc123.supabase.co/', ' sb_publishable_x ')).toEqual({
      url: 'https://abc123.supabase.co',
      key: 'sb_publishable_x',
    });
    expect(readSupabaseEnv(undefined, undefined)).toBeNull();
    expect(readSupabaseEnv('', '')).toBeNull();
    expect(readSupabaseEnv('https://abc123.supabase.co', ['sb', 'secret', 'x'].join('_'))).toBeNull();
    expect(readSupabaseEnv('http://abc123.supabase.co', 'sb_publishable_x')).toBeNull();
  });
});

describe('error messages', () => {
  it('never reveals whether an account exists', () => {
    const wrong = 'البريد أو كلمة المرور غير صحيحة.';
    expect(signInMessage({ status: 400, code: 'invalid_credentials' })).toBe(wrong);
    expect(signInMessage({ status: 400, code: 'email_not_confirmed' })).toBe(wrong);
    expect(signInMessage({ status: 429 })).toContain('انتظر');
    expect(signInMessage({})).toContain('الإنترنت');
  });
  it('explains password problems', () => {
    expect(passwordChangeMessage({ code: 'same_password', status: 422 })).toContain('مختلفة');
    expect(passwordChangeMessage({ code: 'reauthentication_needed', status: 401 })).toBe(
      'لأسباب أمنية، سجّل الخروج ثم ادخل من جديد وأعد المحاولة.',
    );
  });
  it('translates database refusals for guests', () => {
    expect(submitErrorMessage({ message: 'RATE_LIMIT' })).toBe('أرسلت عدة تهانٍ للتو، حاول بعد قليل.');
    expect(submitErrorMessage({ message: 'LINKS_NOT_ALLOWED' })).toContain('روابط');
    expect(submitErrorMessage({ code: '23514' })).toContain('طول');
  });
});

describe('reveal easing', () => {
  it('matches cubic-bezier(.7, 0, .2, 1)', () => {
    const ease = cubicBezier(0.7, 0, 0.2, 1);
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    expect(ease(0.25)).toBeLessThan(0.12);
    expect(ease(0.75)).toBeGreaterThan(0.9);
    for (let i = 1; i <= 50; i++) expect(ease(i / 50)).toBeGreaterThanOrEqual(ease((i - 1) / 50));
  });
});
