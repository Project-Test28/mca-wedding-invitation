/**
 * database/*.sql are the files an owner runs in a new project. They must end in the same state as supabase/migrations/*.
 *   schema.sql   = *_init_schema.sql after every later migration: settings, defaults, replaced functions, new views
 *   policies.sql = *_policies.sql after every later migration: changed policies, new grants, realtime
 * Comments and blank lines may differ. Any statement this script does not know makes it fail.
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const folder = 'supabase/migrations';
const read = async (file) => (await readFile(path.join(root, file), 'utf8')).replace(/\r\n/g, '\n').trim();
const names = (await readdir(path.join(root, folder))).filter((name) => name.endsWith('.sql')).sort();
const migration = (suffix) => names.find((name) => name.endsWith(suffix));

let failed = false;
const report = (ok, label) => {
  console.log(`${ok ? 'ok  ' : 'DIFF'} ${label}`);
  if (!ok) failed = true;
};

/** One entry per statement, without comments between statements. Function bodies stay exactly as written. */
function statements(sql) {
  const list = [];
  let current = '';
  let inBody = false;
  for (const line of sql.split('\n')) {
    if (!current && (!line.trim() || line.startsWith('--'))) continue;
    current += `${line}\n`;
    if (line.split('$$').length % 2 === 0) inBody = !inBody;
    if (!inBody && line.trimEnd().endsWith(';')) {
      list.push(current.trim());
      current = '';
    }
  }
  if (current.trim()) list.push(current.trim());
  return list;
}

const SETTING = /^ {2}\('(\w+)', '(\w+)'\)/gm;
const functionName = (text) => /^create (?:or replace )?function ([\w.]+)\(/.exec(text)?.[1];

const schema = statements(await read(`${folder}/${migration('_init_schema.sql')}`));
const policies = statements(await read(`${folder}/${migration('_policies.sql')}`));
const replaceWhere = (list, test, change) => {
  const index = list.findIndex(test);
  if (index < 0) return false;
  list[index] = change(list[index]);
  return true;
};

/** Each rule: what the statement looks like, and what it does to the two files. Returns false when it has no target. */
const RULES = [
  [
    /^insert into private\.app_settings/,
    (sql) =>
      [...sql.matchAll(SETTING)].every(([, key, value]) =>
        replaceWhere(
          schema,
          (text) => text.startsWith('insert into private.app_settings') && text.includes(`('${key}', `),
          (text) => text.replace(new RegExp(`\\('${key}', '\\w+'\\)`), () => `('${key}', '${value}')`),
        ),
      ),
  ],
  [
    /^create or replace function/,
    (sql) =>
      replaceWhere(
        schema,
        (text) => functionName(text) === functionName(sql),
        () => sql.replace('create or replace function', 'create function'),
      ),
  ],
  [
    /^alter table ([\w.]+) alter column (\w+) set default ('\w+');$/,
    (sql, [, table, column, value]) =>
      replaceWhere(
        schema,
        (text) => text.startsWith(`create table ${table} (`),
        (text) => text.replace(new RegExp(`^( {2}${column} .*? default )'\\w+'`, 'm'), (_, start) => start + value),
      ),
  ],
  [
    /^alter policy ("[^"]+") on ([\w.]+)\s+with check (\([\s\S]*\));$/,
    (sql, [, name, table, check]) =>
      replaceWhere(
        policies,
        (text) => text.startsWith(`create policy ${name} on ${table}`),
        (text) => text.replace(/with check \([\s\S]*\);$/, () => `with check ${check};`),
      ),
  ],
  [
    /^alter policy ("[^"]+") on ([\w.]+)\s+rename to ("[^"]+");$/,
    (sql, [, name, table, next]) =>
      replaceWhere(
        policies,
        (text) => text.startsWith(`create policy ${name} on ${table}`),
        (text) => text.replace(name, () => next),
      ),
  ],
  [/^(create view|revoke all on table) /, (sql) => schema.push(sql) > 0],
  [/^(grant|alter publication) /, (sql) => policies.push(sql) > 0],
  // Changes rows that existed on that day, so a new project does not need it.
  [/^update public\.guestbook_entries set status = 'approved' where status = 'pending';$/, () => true],
];

const later = names.filter((name) => !/_(init_schema|policies)\.sql$/.test(name));
for (const name of later) {
  const unknown = statements(await read(`${folder}/${name}`)).filter((sql) => {
    const rule = RULES.find(([pattern]) => pattern.test(sql));
    return !rule || !rule[1](sql, rule[0].exec(sql));
  });
  report(!unknown.length, `${name}: every statement is understood`);
  unknown.forEach((sql) => console.log(`     ${sql.split('\n')[0]}`));
}

for (const [file, state] of [
  ['database/schema.sql', schema],
  ['database/policies.sql', policies],
]) {
  const actual = statements(await read(file));
  const different = actual.findIndex((text, i) => text !== state[i]);
  const ok = actual.length === state.length && different < 0;
  report(ok, `${file} = the migrations together (${state.length} statements)`);
  if (!ok) console.log(`     first difference at statement ${different < 0 ? state.length + 1 : different + 1}`);
}
process.exit(failed ? 1 : 0);
