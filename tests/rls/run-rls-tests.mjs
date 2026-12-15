/**
 * Real permission tests against the real Supabase project, with nothing but the public key a visitor has.
 *   npm run test:rls
 * Messages are online the moment they are sent, so every message here is one the database has to refuse: nothing is
 * stored, and nothing needs cleaning afterwards. Accepted messages, the numbering and the limits of 50, 300 and 500
 * are tested in database/rls-tests.sql, inside a transaction that is rolled back.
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
const wall = '/rest/v1/guestbook_wall';

async function check(name, request, accept) {
  const answer = await request();
  const ok = accept(answer);
  results.push(ok);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}  [${answer.status}${answer.code ? ` ${answer.code}` : ''}]`);
  if (!ok) console.log(`     ${JSON.stringify(answer.data)?.slice(0, 300)}`);
}

const valid = (n) => ({ name: `${run}-${n}`, message: `TEST- رسالة اختبار رقم ${n}` });

// Writing: only a name and a message, and only good ones
for (const status of ['approved', 'pending', 'rejected'])
  await check(`visitor cannot choose the status (${status})`, () => insert({ ...valid('a'), status }), refused);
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

await check(
  'an empty message is refused',
  () => insert({ ...valid('f'), message: '   ' }),
  ({ status, code }) => status === 400 && code === '23514',
);

// Reading: published messages only, numbered without gaps
await check(
  'the wall shows name, message, time and place, newest first, without gaps',
  () => api('GET', `${wall}?select=*&order=place.desc&limit=1000`),
  ({ status, data }) =>
    status === 200 &&
    data.every(
      (entry, i) =>
        Object.keys(entry).sort().join() === 'created_at,id,message,name,place' && entry.place === data[0].place - i,
    ),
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

// Changing: never, whatever the message. The filter matches nothing even if the database allowed it.
/** 55000: a numbered view accepts no changes from anybody, so the database stops before it looks at permissions. */
const never = (answer) => refused(answer) || answer.code === '55000';
const nobody = `id=eq.${crypto.randomUUID()}`;
for (const [target, address] of [
  ['a message', entries],
  ['the wall', wall],
]) {
  await check(
    `visitor cannot hide or edit ${target}`,
    () => api('PATCH', `${address}?${nobody}`, { body: { name: 'TEST-x' } }),
    never,
  );
  await check(`visitor cannot delete ${target}`, () => api('DELETE', `${address}?${nobody}`), never);
}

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

const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
const settings = await api('GET', '/auth/v1/settings');
console.log(
  settings.data?.disable_signup
    ? 'Public sign-up is closed.'
    : 'WARNING: public sign-up is still open in Supabase (Authentication > Sign In / Providers > Allow new users to sign up).',
);
process.exit(failed ? 1 : 0);
