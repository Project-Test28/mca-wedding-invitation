import { test as base, expect, type Page, type Route, type WebSocketRoute } from '@playwright/test';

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

/** The fields a visitor receives, and the place the view public.guestbook_wall adds. */
const shown = ({ id, name, message, created_at }: Entry) => ({ id, name, message, created_at });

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
  /** How many times a page has asked for the list. */
  reads = 0;
  insertError: Failure | null = null;
  passwordError: Failure | null = null;
  refuseChanges = false;
  newPassword: string | null = null;
  offline = false;
  /** False: the live connection is refused, as on networks that block WebSockets. */
  realtime = true;
  private listeners = new Map<WebSocketRoute, { topic: string; joinRef: string }>();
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

  async attach(page: Page, rest = 'https://e2e-test.supabase.co/**', live = /^wss:\/\/e2e-test\.supabase\.co\//) {
    await page.route(rest, (route) => this.answer(route));
    await page.routeWebSocket(live, (socket) => this.talk(socket));
  }

  get listening() {
    return this.listeners.size;
  }

  /** Supabase Realtime, as far as the guestbook needs it. Messages are [join_ref, ref, topic, event, payload]. */
  private talk(socket: WebSocketRoute) {
    socket.onMessage((text) => {
      const [joinRef, ref, topic, event, payload] = JSON.parse(String(text)) as [string, string, string, string, never];
      const reply = (status: string, response: object) =>
        socket.send(JSON.stringify([joinRef, ref, topic, 'phx_reply', { status, response }]));
      if (event !== 'phx_join') {
        if (event === 'phx_leave') this.listeners.delete(socket);
        return reply('ok', {});
      }
      if (!this.realtime) return reply('error', { reason: 'refused' });
      const { config } = payload as { config: { postgres_changes: object[] } };
      this.listeners.set(socket, { topic, joinRef });
      reply('ok', { postgres_changes: config.postgres_changes.map((change, i) => ({ ...change, id: i + 1 })) });
    });
    socket.onClose(() => this.listeners.delete(socket));
  }

  private announce(type: 'INSERT' | 'DELETE', record: object) {
    const data = {
      schema: 'public',
      table: 'guestbook_entries',
      type,
      commit_timestamp: new Date().toISOString(),
      columns: [{ name: 'id', type: 'uuid' }],
      record: type === 'INSERT' ? record : {},
      old_record: type === 'DELETE' ? record : {},
      errors: null,
    };
    for (const [socket, { topic, joinRef }] of this.listeners)
      socket.send(JSON.stringify([joinRef, null, topic, 'postgres_changes', { ids: [1], data }]));
  }

  /** A message from another guest: published at once, like in the database. */
  receive(name: string, message: string): Entry {
    const last = Math.max(0, ...this.entries.map((entry) => Date.parse(entry.created_at)));
    const entry: Entry = {
      id: crypto.randomUUID(),
      name,
      message,
      status: 'approved',
      created_at: new Date(Math.max(Date.now(), last + 1)).toISOString(),
    };
    this.entries.push(entry);
    this.announce('INSERT', { id: entry.id });
    return entry;
  }

  remove(gone: (entry: Entry) => boolean) {
    const removed = this.entries.filter(gone);
    this.entries = this.entries.filter((entry) => !removed.includes(entry));
    removed.forEach(({ id }) => this.announce('DELETE', { id }));
    return removed;
  }

  /** public.guestbook_wall: published messages, numbered in the order of sending. */
  private wall() {
    return this.entries
      .filter(({ status }) => status === 'approved')
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((entry, i) => ({ ...shown(entry), place: i + 1 }));
  }

  async answer(route: Route) {
    await this.waiting;
    if (this.offline) return route.abort('internetdisconnected');
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, POST, DELETE, PUT, OPTIONS',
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
    const limit = Number(url.searchParams.get('limit') ?? 1000);
    const rows = (all: object[]) =>
      json(all.slice(0, limit), 200, {
        'content-range': `${all.length ? `0-${Math.min(limit, all.length) - 1}` : '*'}/${all.length}`,
      });

    if (url.pathname === '/rest/v1/guestbook_wall' && method === 'GET') {
      this.reads++;
      const upTo = Number(url.searchParams.get('place')?.replace('lte.', '') ?? Infinity);
      const wall = this.wall().filter(({ place }) => place <= upTo);
      return rows(url.searchParams.get('order') === 'place.desc' ? wall.reverse() : wall);
    }
    if (url.pathname !== '/rest/v1/guestbook_entries')
      return json({ message: `unexpected ${method} ${url.pathname}` }, 500);
    if (method === 'POST') {
      if (this.insertError) return json(this.insertError.body, this.insertError.status);
      const sent = request.postDataJSON() as { name: string; message: string };
      this.inserts.push(sent);
      return json(shown(this.receive(sent.name, sent.message)), 201);
    }
    if (method === 'DELETE') {
      if (this.refuseChanges) return json([]);
      const id = url.searchParams.get('id')?.replace('eq.', '');
      return json(this.remove((entry) => entry.id === id).map((entry) => ({ id: entry.id })));
    }
    if (method === 'GET' && url.searchParams.get('status') === 'neq.approved')
      return rows(this.entries.filter(({ status }) => status !== 'approved').map(shown));
    return json({ message: `unexpected ${method} ${url.pathname}${url.search}` }, 500);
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
