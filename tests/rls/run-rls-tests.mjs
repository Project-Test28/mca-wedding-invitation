/**
 * Real permission tests against the real Supabase project, with nothing but the public key a visitor has.
 *   npm run test:rls
 * Visitors cannot delete anything, so run database/cleanup-test-data.sql (Supabase SQL editor or MCP) before and after.
 */
import path from 'node:path';
import { loadEnv } from 'vite';

const env = loadEnv('production', path.resolve(import.meta.dirname, '../..'), 'VITE_');
const url = env.VITE_SUPABASE_URL?.replace(/\/+$/, '');
const key = env.VITE_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key?.startsWith('sb_publishable_')) {
  console.error('VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY are missing from .env.local');
  process.exit(1);
}

const run = `TEST-${Date.now().toString(36)}`;
const results = [];

async function api(method, address, { body, headers = {} } = {}) {
  const response = await fetch(`${url}${address}`, {
    method,
    headers: { apikey: key, 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: response.status, data, code: data?.code ?? data?.error_code ?? '' };
}
const entries = '/rest/v1/guestbook_entries';
const insert = (body, headers) => api('POST', entries, { body, headers: { prefer: 'return=minimal', ...headers } });
const refused = ({ status }) => status === 401 || status === 403;
const noRows = ({ status, data }) => status === 200 && Array.isArray(data) && data.length === 0;

async function check(name, request, accept) {
  const answer = await request();
  const ok = accept(answer);
  results.push(ok);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}  [${answer.status}${answer.code ? ` ${answer.code}` : ''}]`);
  if (!ok) console.log(`     ${JSON.stringify(answer.data)?.slice(0, 300)}`);
}

const valid = (n) => ({ name: `${run}-${n}`, message: `TEST- رسالة اختبار رقم ${n}` });

// Refused before they count towards the rate limit
await check(
  'visitor cannot publish directly (status = approved)',
  () => insert({ ...valid('a'), status: 'approved' }),
  refused,
);
await check(
  'visitor cannot set reviewed_by',
  () => insert({ ...valid('b'), reviewed_by: crypto.randomUUID() }),
  refused,
);
await check('visitor cannot choose created_at', () => insert({ ...valid('c'), created_at: '2020-01-01' }), refused);
await check(
  'name of one letter is refused',
  () => insert({ name: 'T', message: 'TEST- قصير' }),
  ({ status, code }) => status === 400 && code === '23514',
);
await check(
  'message of 501 characters is refused',
  () => insert({ ...valid('d'), message: `TEST-${'م'.repeat(496)}` }),
  ({ status, code }) => status === 400 && code === '23514',
);
await check(
  'links are refused',
  () => insert({ ...valid('e'), message: 'TEST- www.example.com' }),
  ({ status, data }) => status === 422 && data?.message === 'LINKS_NOT_ALLOWED',
);

// Sending and reading
await check(
  'visitor sends a message',
  () => insert(valid(1)),
  ({ status }) => status === 201,
);
await check(
  'visitor cannot read it back',
  () => api('GET', `${entries}?select=id,name,message&name=like.${run}*`),
  noRows,
);
await check(
  'visitor sees no pending message at all',
  () => api('GET', `${entries}?select=id&status=eq.pending`),
  noRows,
);
await check(
  'visitor sees no rejected message at all',
  () => api('GET', `${entries}?select=id&status=eq.rejected`),
  noRows,
);
await check(
  'visitor cannot approve',
  () =>
    api('PATCH', `${entries}?name=like.${run}*`, {
      body: { status: 'approved' },
      headers: { prefer: 'return=representation' },
    }),
  (r) => refused(r) || noRows(r),
);
await check(
  'visitor cannot delete',
  () => api('DELETE', `${entries}?name=like.${run}*`, { headers: { prefer: 'return=representation' } }),
  (r) => refused(r) || noRows(r),
);

// Administration and private data
await check(
  'visitor cannot read admin_users',
  () => api('GET', '/rest/v1/admin_users?select=*'),
  (r) => refused(r) || noRows(r),
);
await check(
  'visitor cannot join admin_users',
  () => api('POST', '/rest/v1/admin_users', { body: { user_id: crypto.randomUUID() } }),
  refused,
);
await check(
  'is_admin() is false for a visitor',
  () => api('POST', '/rest/v1/rpc/is_admin', { body: {} }),
  ({ status, data }) => status === 200 && data === false,
);
for (const table of ['guestbook_rate_limits', 'app_settings']) {
  await check(
    `private.${table} is not reachable`,
    () => api('GET', `/rest/v1/${table}?select=*`, { headers: { 'accept-profile': 'private' } }),
    ({ status }) => status >= 400,
  );
  await check(
    `${table} does not exist in the public API`,
    () => api('GET', `/rest/v1/${table}?select=*`),
    ({ status }) => status === 404,
  );
}

// Rate limit: 50 messages in 10 minutes from one address (the first one was sent above)
const LIMIT = 50;
await check(
  `messages 2 to ${LIMIT} are accepted`,
  async () => {
    for (let n = 2; n <= LIMIT; n++) {
      const answer = await insert(valid(n));
      if (answer.status !== 201) return { ...answer, data: { refusedAt: n, answer: answer.data } };
    }
    return { status: 201, data: null, code: '' };
  },
  ({ status }) => status === 201,
);
await check(
  `message ${LIMIT + 1} within 10 minutes is refused`,
  () => insert(valid(LIMIT + 1)),
  ({ status, data }) => status === 429 && data?.message === 'RATE_LIMIT',
);
await check(
  'a forged address does not reset the limit',
  () => insert(valid(LIMIT + 2), { 'x-forwarded-for': '203.0.113.7', 'x-real-ip': '203.0.113.7' }),
  ({ status }) => status === 429,
);

const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
const settings = await api('GET', '/auth/v1/settings');
console.log(
  settings.data?.disable_signup
    ? 'Public sign-up is closed.'
    : 'WARNING: public sign-up is still open in Supabase (Authentication > Sign In / Providers > Allow new users to sign up).',
);
console.log('Now run database/cleanup-test-data.sql');
process.exit(failed ? 1 : 0);
