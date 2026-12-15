/**
 * Fails if anything secret is about to be published.
 *   npm run scan:secrets                 everything git would publish, and dist
 *   node scripts/scan-secrets.mjs <dir>  any folder, e.g. an extracted delivery ZIP (strict about forbidden files)
 * Findings show the file, line and rule only. The value itself is never printed.
 */
import { existsSync } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const target = process.argv[2];
const root = path.resolve(target ?? path.join(import.meta.dirname, '..'));
const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'test-results',
  'playwright-report',
  'dist-e2e',
  'dist-noenv',
  'delivery',
]);
const LOCAL_ONLY = new Set(['.env.local', '.env', '.mcp.json', '.env.local.bak', '.mcp.json.bak']); // ignored by git, never shipped
const BINARY = /\.(png|jpe?g|webp|woff2?|ico|zip|gz)$/i;

const RULES = [
  ['Supabase secret key', /sb_secret_[A-Za-z0-9_-]{8,}/],
  ['Supabase access token', /\bsbp_[a-f0-9]{30,}/],
  ['JSON Web Token', /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
  ['database address with password', /postgres(?:ql)?:\/\/[^\s:@/]+:[^\s@[\]<>]+@/i],
  ['private key', /-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----/],
  ['GitHub token', /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/],
  ['Google credential', /\b(?:AIza[A-Za-z0-9_-]{35}|GOCSPX-[A-Za-z0-9_-]{20,}|ya29\.[A-Za-z0-9_-]{20,})/],
  ['cloud access key', /\bAKIA[A-Z0-9]{16}\b/],
  [
    'personal e-mail address',
    /[\w.+-]+@(?:gmail|googlemail|hotmail|outlook|live|yahoo|icloud|proton(?:mail)?)\.[a-z]{2,}/i,
  ],
  [
    'secret assigned in a file',
    /(?:SERVICE_ROLE_KEY|SECRET_KEY|DB_PASSWORD|DATABASE_PASSWORD|APP_PASSWORD)\s*[:=]\s*["']?[A-Za-z0-9_\-+/=]{8,}/i,
  ],
];
// Stricter inside anything the browser receives: these words have no business there at all.
const SITE = /^(?:source-code\/)?(?:src|public|dist|index\.html|vite\.config\.ts)/;
const SITE_RULES = [['service_role mentioned in site code', /service_role/i]];

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) yield* walk(full);
    } else yield full;
  }
}

/** Inside the repository: what git tracks or would add, plus the built site. Anywhere else: every file. */
async function* published() {
  const git = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (target || git.status !== 0) return yield* walk(root);
  for (const name of git.stdout.split('\0').filter(Boolean)) {
    const full = path.join(root, name);
    if (existsSync(full)) yield full;
  }
  if (existsSync(path.join(root, 'dist'))) yield* walk(path.join(root, 'dist'));
}

const findings = [];
let files = 0;
for await (const file of published()) {
  const name = path.relative(root, file).split(path.sep).join('/');
  if (LOCAL_ONLY.has(path.basename(file))) {
    if (target) findings.push(`${name}: forbidden file`);
    continue;
  }
  if (BINARY.test(file) || (await stat(file)).size > 8 * 1024 * 1024) continue;
  files++;
  const lines = (await readFile(file, 'utf8')).split('\n');
  const rules = SITE.test(name) ? [...RULES, ...SITE_RULES] : RULES;
  // supabase-js itself contains the bare prefix (it refuses such keys), so built files are checked for full keys only.
  if (SITE.test(name) && !/(^|\/)dist\//.test(name)) rules.push(['secret key prefix in site code', /sb_secret_/i]);
  lines.forEach((line, i) => {
    for (const [label, pattern] of rules) if (pattern.test(line)) findings.push(`${name}:${i + 1}: ${label}`);
  });
}
if (!files) findings.push('nothing was scanned');
if (findings.length) {
  console.error(`scan-secrets: ${findings.length} problem(s)\n${findings.map((f) => `  - ${f}`).join('\n')}`);
  process.exit(1);
}
console.log(`scan-secrets: clean (${files} text files)`);
