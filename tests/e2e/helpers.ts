import { test as base, expect, type Page, type Route } from '@playwright/test';

export { expect };
export const OWNER = 'manager@example.com';
export const NO_SUPABASE = 'http://localhost:4174/mca-wedding-invitation/';
export const VITE_PREVIEW = 'http://localhost:4175/mca-wedding-invitation/';

interface Entry {
  id: string;
  name: string;
  message: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
}

interface Failure {
  status: number;
  body: object;
}

/** Stand-in for the Supabase project: same addresses and answers, kept in memory. */
export class FakeSupabase {
  entries: Entry[] = [];
  isAdmin = true;
  password = 'the-right-password';
  inserts: unknown[] = [];
  insertError: Failure | null = null;
  passwordError: Failure | null = null;
  refuseChanges = false;
  newPassword: string | null = null;
  offline = false;
  private waiting: Promise<void> = Promise.resolve();
  release: () => void = () => {};

  /** Every answer waits until release() is called. */
  hold() {
    this.waiting = new Promise((resolve) => (this.release = resolve));
  }

  seed(status: Entry['status'], count: number, text = 'ألف مبروك، بارك الله لكما وبارك عليكما.') {
    for (let i = 0; i < count; i++) {
      const n = this.entries.length + 1;
      this.entries.push({
        id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
        name: `ضيف ${n}`,
        message: text,
        status,
        created_at: new Date(Date.now() - n * 3_600_000).toISOString(),
      });
    }
  }

  async attach(page: Page) {
    await page.route('https://e2e-test.supabase.co/**', (route) => this.answer(route));
  }

  async answer(route: Route) {
    await this.waiting;
    if (this.offline) return route.abort('internetdisconnected');
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, POST, PATCH, DELETE, PUT, HEAD, OPTIONS',
      'access-control-allow-headers': request.headers()['access-control-request-headers'] ?? '*',
      'access-control-expose-headers': 'content-range',
    };
    const json = (body: unknown, status = 200, extra = {}) =>
      route.fulfill({
        status,
        headers: { ...headers, ...extra },
        contentType: 'application/json',
        body: JSON.stringify(body),
      });
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers });

    if (url.pathname.startsWith('/auth/v1/'))
      return this.answerAuth(route, url.pathname.slice(9), method, json, headers);
    if (url.pathname === '/rest/v1/rpc/is_admin') return json(this.isAdmin);
    if (url.pathname !== '/rest/v1/guestbook_entries')
      return json({ message: `unexpected ${method} ${url.pathname}` }, 500);

    const filter = (key: string) => url.searchParams.get(key)?.replace(/^eq\./, '');
    const matches = this.entries.filter(
      (entry) =>
        (!filter('status') || entry.status === filter('status')) && (!filter('id') || entry.id === filter('id')),
    );
    if (method === 'POST') {
      if (this.insertError) return json(this.insertError.body, this.insertError.status);
      this.inserts.push(request.postDataJSON());
      return route.fulfill({ status: 201, headers });
    }
    if (method === 'PATCH' || method === 'DELETE') {
      if (this.refuseChanges) return json([]);
      if (method === 'PATCH') matches.forEach((entry) => Object.assign(entry, request.postDataJSON()));
      else this.entries = this.entries.filter((entry) => !matches.includes(entry));
      return json(matches.map(({ id }) => ({ id })));
    }
    const total = { 'content-range': `${matches.length ? `0-${matches.length - 1}` : '*'}/${matches.length}` };
    if (method === 'HEAD') return route.fulfill({ status: 200, headers: { ...headers, ...total } });
    const offset = Number(url.searchParams.get('offset') ?? 0);
    const limit = Number(url.searchParams.get('limit') ?? 1000);
    const sorted = [...matches].sort((a, b) => b.created_at.localeCompare(a.created_at));
    return json(sorted.slice(offset, offset + limit), 200, total);
  }

  private async answerAuth(
    route: Route,
    endpoint: string,
    method: string,
    json: (body: unknown, status?: number) => Promise<void>,
    headers: Record<string, string>,
  ) {
    const user = {
      id: '11111111-1111-4111-8111-111111111111',
      aud: 'authenticated',
      role: 'authenticated',
      email: OWNER,
      app_metadata: {},
      user_metadata: {},
      created_at: '2026-12-01T00:00:00Z',
    };
    if (endpoint === 'logout') return route.fulfill({ status: 204, headers });
    if (endpoint === 'user') {
      if (method === 'PUT') {
        if (this.passwordError) return json(this.passwordError.body, this.passwordError.status);
        this.newPassword = (route.request().postDataJSON() as { password: string }).password;
      }
      return json(user);
    }
    const { password } = route.request().postDataJSON() as { password?: string };
    if (password !== this.password)
      return json({ code: 'invalid_credentials', message: 'Invalid login credentials' }, 400);
    return json({
      access_token: fakeJwt(user.id),
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      refresh_token: 'fake-refresh',
      user,
    });
  }
}

export function fakeJwt(sub: string): string {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + 3600;
  return `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub, role: 'authenticated', exp })}.c2lnbmF0dXJl`;
}

/** Every test gets the fake database, an offline map, and fails on any console error it did not announce. */
export const test = base.extend<{ db: FakeSupabase; expectedErrors: RegExp[] }>({
  // eslint-disable-next-line no-empty-pattern
  expectedErrors: async ({}, use) => use([]),
  db: [
    async ({ page, expectedErrors }, use) => {
      const problems: string[] = [];
      page.on('console', (message) => {
        if (message.type() === 'error') problems.push(message.text());
      });
      page.on('pageerror', (error) => problems.push(String(error)));
      await page.route(/https:\/\/(maps|www)\.google\.com\//, (route) =>
        route.fulfill({ contentType: 'text/html', body: '<html lang="ar"><title>map</title></html>' }),
      );
      const db = new FakeSupabase();
      await db.attach(page);
      await use(db);
      expect(problems.filter((text) => !expectedErrors.some((pattern) => pattern.test(text)))).toEqual([]);
    },
    { auto: true },
  ],
});

export async function openInvitation(page: Page, query = '?intro=0') {
  await page.goto(query);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}

/** Scrolls the whole page once, so everything that loads or appears on scroll is there. */
export async function scrollThrough(page: Page, visit?: () => Promise<void>) {
  const { height, step } = await page.evaluate(() => ({
    height: document.documentElement.scrollHeight,
    step: window.innerHeight * 0.6,
  }));
  for (let y = 0; y < height; y += step) {
    await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
    await page.waitForTimeout(90);
    await visit?.();
  }
}

export async function signIn(page: Page) {
  await page.goto('admin');
  await page.getByLabel('البريد الإلكتروني').fill(OWNER);
  await page.getByLabel('كلمة المرور', { exact: true }).fill('the-right-password');
  await page.getByRole('button', { name: 'دخول' }).click();
  await expect(page.getByRole('heading', { name: 'إدارة التهاني' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'تسجيل الخروج' })).toBeVisible();
}
