/** Performance budget of the production build. */
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const dist = path.resolve(import.meta.dirname, '../dist');
const html = await readFile(path.join(dist, 'index.html'), 'utf8');
const assets = await readdir(path.join(dist, 'assets'));
const kb = (bytes) => bytes / 1024;
const initial = assets.filter((file) => file.endsWith('.js') && html.includes(file));
let js = 0;
for (const file of initial) js += gzipSync(await readFile(path.join(dist, 'assets', file))).length;
const logo = (await readFile(path.join(dist, 'brand/mca-logo-640.webp'))).length;

const checks = [
  ['initial JavaScript (gzip)', kb(js), 130],
  ['largest logo', kb(logo), 60],
];
let failed = !initial.length;
for (const [label, value, limit] of checks) {
  const ok = value < limit;
  if (!ok) failed = true;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}: ${value.toFixed(1)} KB (limit ${limit} KB)`);
}
process.exit(failed ? 1 : 0);
