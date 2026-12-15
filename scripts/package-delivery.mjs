/**
 * Creates delivery/MCA-Wedding-Invitation.zip and proves that it works.   npm run delivery
 * The archive is extracted to a new temporary folder, checked, installed with `npm ci`, built, and scanned for secrets.
 */
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import JSZip from 'jszip';
import { npm } from './lib/run.mjs';

const root = path.resolve(import.meta.dirname, '..');
const target = path.join(root, 'delivery', 'MCA-Wedding-Invitation.zip');
const TOP = 'MCA-Wedding-Invitation-Delivery';

// Never shipped, wherever they are.
const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'delivery',
  'test-results',
  'playwright-report',
  'blob-report',
  'coverage',
  '.vscode',
  '.idea',
  '.temp',
  '.claude',
]);
const SKIP_FILES = [
  /^\.env(?!\.example$)/,
  /^\.mcp\.json(?!\.example$)/,
  /\.log$/,
  /\.local$/,
  /\.bak$/,
  /\.local\.sql$/,
  /^Thumbs\.db$/,
  /^\.DS_Store$/,
];
// Internal documents are listed once, in .gitignore. The source code in the archive is exactly what may be published.
const INTERNAL = /# internal documents.*\n((?:\/.+\n)+)/
  .exec((await readFile(path.join(root, '.gitignore'), 'utf8')).replace(/\r\n/g, '\n'))[1]
  .trim()
  .split('\n')
  .map((line) => `source-code${line}`);
const skipDir = (name) => SKIP_DIRS.has(name) || /^dist(-|$)/.test(name);
const skipFile = (name) => SKIP_FILES.some((rule) => rule.test(name));

const REQUIRED = [
  ...[
    'src/config/wedding.ts',
    'src/main.tsx',
    'public/og/og-image.jpg',
    'public/brand/mca-logo-640.webp',
    'assets/references/logo-2.jpg',
  ],
  ...[
    'scripts/package-delivery.mjs',
    'tests/e2e/splash.spec.ts',
    'tests/rls/run-rls-tests.mjs',
    'supabase/migrations',
    'database/schema.sql',
  ],
  ...[
    '.github/workflows/deploy.yml',
    'package.json',
    'package-lock.json',
    'tsconfig.json',
    'tsconfig.node.json',
    'vite.config.ts',
  ],
  ...['playwright.config.ts', '.env.example', '.gitignore', 'README.md', 'index.html'],
].map((name) => `source-code/${name}`);
REQUIRED.push(
  ...['schema.sql', 'policies.sql', 'owner-setup.sql', 'rls-tests.sql'].map((name) => `database/${name}`),
  ...[
    'README_AR',
    'SUPABASE_SETUP_AR',
    'OWNER_ACCOUNT_SETUP_AR',
    'GITHUB_DEPLOYMENT_AR',
    'UPDATING_AR',
    'DESIGN_REVIEW_AR',
    'TEST_REPORT_AR',
    'FINAL_REPORT_AR',
    'UPDATE_REPORT_AR',
  ].map((name) => `documentation/${name}.md`),
  ...[
    'mobile-splash',
    'mobile-burst',
    'mobile-homepage',
    'mobile-date-countdown',
    'mobile-timeline',
    'mobile-location',
    'mobile-guestbook',
  ].map((name) => `screenshots/${name}.png`),
  ...[
    'mobile-admin-login',
    'desktop-homepage',
    'desktop-timeline',
    'og-image-preview',
    'mobile-fullpage',
    'desktop-fullpage',
  ].map((name) => `screenshots/${name}.png`),
  '.env.example',
);

const zip = new JSZip();
async function addFolder(from, to, skip = new Set()) {
  for (const entry of (await readdir(from, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(from, entry.name);
    if (entry.isDirectory()) {
      if (!skipDir(entry.name) && !skip.has(entry.name)) await addFolder(full, `${to}/${entry.name}`);
    } else if (
      entry.isFile() &&
      !skipFile(entry.name) &&
      !INTERNAL.includes(`${to}/${entry.name}`.slice(TOP.length + 1))
    ) {
      zip.file(`${to}/${entry.name}`, await readFile(full), { date: (await stat(full)).mtime });
    }
  }
}
await addFolder(root, `${TOP}/source-code`, new Set(['screenshots']));
for (const folder of ['database', 'documentation', 'screenshots'])
  await addFolder(path.join(root, folder), `${TOP}/${folder}`);
for (const report of ['FINAL_REPORT_AR.md', 'UPDATE_REPORT_AR.md'])
  zip.file(`${TOP}/documentation/${report}`, await readFile(path.join(root, report)));
zip.file(`${TOP}/.env.example`, await readFile(path.join(root, '.env.example')));

await mkdir(path.dirname(target), { recursive: true });
await writeFile(
  target,
  await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 9 } }),
);

// From here on, only the written file counts.
const failures = [];
const check = (label, ok) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`);
  if (!ok) failures.push(label);
};
const archive = await JSZip.loadAsync(await readFile(target));
const names = Object.values(archive.files)
  .filter((file) => !file.dir)
  .map((file) => file.name);
const groups = Object.groupBy(names, (name) => name.split('/').slice(1, 3).join('/'));
console.log(`${names.length} files`);
for (const [group, files] of Object.entries(groups))
  console.log(`  ${group}${files.length > 1 ? `  (${files.length})` : ''}`);

const temporary = await mkdtemp(path.join(os.tmpdir(), 'mca-delivery-'));
try {
  for (const name of names) {
    const file = path.resolve(temporary, name);
    if (!file.startsWith(temporary + path.sep)) throw new Error(`unsafe path in the archive: ${name}`);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, await archive.files[name].async('nodebuffer'));
  }
  const extracted = path.join(temporary, TOP);
  const missing = REQUIRED.filter((name) => !existsSync(path.join(extracted, name)));
  check(
    `all ${REQUIRED.length} required files are there${missing.length ? `, missing: ${missing.join(', ')}` : ''}`,
    !missing.length,
  );
  const forbidden = names.filter(
    (name) =>
      INTERNAL.includes(name.slice(TOP.length + 1)) ||
      name.split('/').some((part, i, all) => (i < all.length - 1 ? skipDir(part) : skipFile(part))),
  );
  check(`no forbidden files${forbidden.length ? `: ${forbidden.join(', ')}` : ''}`, !forbidden.length);

  const scan = () =>
    spawnSync(process.execPath, [path.join(root, 'scripts/scan-secrets.mjs'), extracted], {
      stdio: ['ignore', 'ignore', 'inherit'],
    }).status === 0;
  check('no secrets in the extracted files', scan());

  const cwd = path.join(extracted, 'source-code');
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('VITE_')));
  const quiet = { cwd, env, stdio: ['ignore', 'ignore', 'inherit'] };
  check('npm ci', npm(['ci', '--no-audit', '--no-fund', '--loglevel=error'], quiet) === 0);
  check('npm run build', npm(['run', 'build'], quiet) === 0 && existsSync(path.join(cwd, 'dist/admin/index.html')));
} finally {
  await rm(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}

console.log(`\n${target}\n${((await stat(target)).size / 1024 / 1024).toFixed(1)} MB`);
if (failures.length) {
  console.error(`delivery FAILED: ${failures.length} problem(s)`);
  process.exit(1);
}
console.log('delivery verified');
