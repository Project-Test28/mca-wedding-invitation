/**
 * database/*.sql are the files an owner runs in a new project. They must end in the same state as supabase/migrations/*.
 *   schema.sql   = *_init_schema.sql after every later migration (settings and replaced functions)
 *   policies.sql = *_policies.sql
 */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const folder = 'supabase/migrations';
const read = async (file) => (await readFile(path.join(root, file), 'utf8')).replace(/\r\n/g, '\n').trim();
const names = (await readdir(path.join(root, folder))).filter((name) => name.endsWith('.sql')).sort();
const migration = (suffix) => names.find((name) => name.endsWith(suffix));
const withoutComments = (sql) => sql.replace(/^--.*\n/gm, '').replace(/\n{2,}/g, '\n');

const FUNCTION = /^create (?:or replace )?function ([\w.]+)\([\s\S]*?^\$\$;$/gm;
const SETTING = /^ {2}\('(\w+)', '(\w+)'\)/gm;

let failed = false;
const report = (ok, label) => {
  console.log(`${ok ? 'ok  ' : 'DIFF'} ${label}`);
  if (!ok) failed = true;
};

const policies = migration('_policies.sql');
report(
  policies && (await read('database/policies.sql')) === (await read(`${folder}/${policies}`)),
  `database/policies.sql = ${policies ?? 'missing migration'}`,
);

const init = migration('_init_schema.sql');
let state = init ? await read(`${folder}/${init}`) : '';
const later = names.filter((name) => name !== init && name !== policies);
for (const name of later) {
  const sql = await read(`${folder}/${name}`);
  let rest = sql.replace(/^insert into private\.app_settings[\s\S]*?;$/gm, '');
  for (const [, key, value] of sql.matchAll(SETTING)) {
    const updated = state.replace(new RegExp(`\\('${key}', '\\w+'\\)`), () => `('${key}', '${value}')`);
    if (!state.includes(`('${key}', `)) report(false, `${name}: unknown setting ${key}`);
    state = updated;
  }
  for (const [text, functionName] of sql.matchAll(FUNCTION)) {
    const old = [...state.matchAll(FUNCTION)].find((match) => match[1] === functionName)?.[0];
    if (!old) report(false, `${name}: ${functionName} is not in the first migration`);
    else state = state.replace(old, () => text.replace('create or replace function', 'create function'));
    rest = rest.replace(text, '');
  }
  // Anything else would be missing from schema.sql without this script noticing.
  report(!withoutComments(`${rest}\n`).trim(), `${name}: only settings and functions`);
}
report(
  withoutComments(await read('database/schema.sql')) === withoutComments(state),
  `database/schema.sql = ${[init, ...later].join(' + ')}`,
);
process.exit(failed ? 1 : 0);
