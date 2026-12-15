#!/usr/bin/env node
/**
 * MCA Wedding Invitation — one-time setup helper.
 *
 * Writes `.env.local` (Supabase URL + publishable key) and `.mcp.json`
 * (Supabase MCP server scoped to this project only), then checks that the
 * values work and that public sign-up is disabled.
 *
 * It never asks for, and refuses to store, secret keys or passwords.
 *
 * Usage:
 *   node scripts/setup-kit.mjs
 *   node scripts/setup-kit.mjs --url <project-url-or-id> --key <sb_publishable_...> [--github <username>] [--yes] [--skip-check]
 *
 * Output is in English on purpose: terminals do not render Arabic well.
 * The Arabic guide (documentation/README_AR.md) explains every step.
 */
import { readFile, writeFile, copyFile, access } from 'node:fs/promises';
import { constants } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout, argv, exit, versions } from 'node:process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENV_PATH = path.join(ROOT, '.env.local');
const MCP_PATH = path.join(ROOT, '.mcp.json');
const REPO_NAME = 'mca-wedding-invitation';
const BASE_PATH = `/${REPO_NAME}/`;
const MCP_FEATURES = 'database%2Cdocs%2Cdevelopment%2Cdebugging';

const c = {
  ok: (s) => `\x1b[32m[OK]\x1b[0m ${s}`,
  warn: (s) => `\x1b[33m[WARN]\x1b[0m ${s}`,
  err: (s) => `\x1b[31m[ERROR]\x1b[0m ${s}`,
  info: (s) => `\x1b[36m[..]\x1b[0m ${s}`,
  bold: (s) => `\x1b[1m${s}\x1b[0m`,
};

// ---------- pure helpers (exported for tests) ----------

/** Accepts a project URL, a bare project id, or a dashboard URL. Returns the project ref or null. */
export function extractProjectRef(input) {
  const s = String(input ?? '').trim().replace(/^["']|["']$/g, '');
  if (!s) return null;
  const patterns = [
    /^https?:\/\/([a-z0-9]+)\.supabase\.(?:co|in)\/?/i,
    /^([a-z0-9]+)\.supabase\.(?:co|in)\/?$/i,
    /supabase\.com\/dashboard\/project\/([a-z0-9]+)/i,
    /^([a-z0-9]{15,40})$/i,
  ];
  for (const re of patterns) {
    const m = s.match(re);
    if (m) return m[1].toLowerCase();
  }
  return null;
}

export function isValidRef(ref) {
  return typeof ref === 'string' && /^[a-z0-9]{15,40}$/.test(ref);
}

function decodeJwtPayload(token) {
  try {
    const part = token.split('.')[1];
    const json = Buffer.from(part.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/** Classifies a pasted key. Never echoes the key back. */
export function classifyKey(input) {
  const k = String(input ?? '').trim().replace(/^["']|["']$/g, '');
  if (!k) return { kind: 'empty' };
  if (k.startsWith('sb_secret_')) return { kind: 'secret' };
  if (k.startsWith('sbp_')) return { kind: 'personal-access-token' };
  if (/^sb_publishable_[A-Za-z0-9_-]{10,}$/.test(k)) return { kind: 'publishable', key: k };
  if (k.startsWith('eyJ')) {
    const p = decodeJwtPayload(k);
    if (p?.role === 'service_role') return { kind: 'secret' };
    if (p?.role === 'anon') return { kind: 'legacy-anon', key: k, ref: p.ref };
    return { kind: 'unknown' };
  }
  return { kind: 'unknown' };
}

export function normalizeGithubUser(input) {
  const s = String(input ?? '').trim().replace(/^@/, '');
  if (!s) return '';
  return /^[a-z0-9](?:[a-z0-9-]{0,38})$/i.test(s) ? s.toLowerCase() : null;
}

export function buildEnv({ ref, key, githubUser }) {
  const siteUrl = githubUser ? `https://${githubUser}.github.io${BASE_PATH}` : `http://localhost:5173${BASE_PATH}`;
  return [
    '# Local environment for MCA Wedding Invitation.',
    '# Created by scripts/setup-kit.mjs. Never commit or share this file.',
    '# Only PUBLIC values belong here (project URL + publishable key). No secret keys, no passwords.',
    `VITE_SUPABASE_URL=https://${ref}.supabase.co`,
    `VITE_SUPABASE_PUBLISHABLE_KEY=${key}`,
    `VITE_SITE_URL=${siteUrl}`,
    `VITE_BASE_PATH=${BASE_PATH}`,
    `GITHUB_USERNAME=${githubUser || ''}`,
    '',
  ].join('\n');
}

export function buildMcpJson(ref) {
  return (
    JSON.stringify(
      {
        mcpServers: {
          supabase: {
            type: 'http',
            url: `https://mcp.supabase.com/mcp?project_ref=${ref}&features=${MCP_FEATURES}`,
          },
        },
      },
      null,
      2,
    ) + '\n'
  );
}

// ---------- CLI ----------

function parseArgs(args) {
  const out = {};
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--yes' || a === '-y') out.yes = true;
    else if (a === '--skip-check') out.skipCheck = true;
    else if (a.startsWith('--')) out[a.slice(2)] = args[++i];
  }
  return out;
}

async function exists(p) {
  try {
    await access(p, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function checkSupabase(ref, key) {
  const url = `https://${ref}.supabase.co/auth/v1/settings`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const res = await fetch(url, { headers: { apikey: key }, signal: ctrl.signal });
    if (res.status === 401 || res.status === 403) return { state: 'bad-key', status: res.status };
    if (!res.ok) return { state: 'http-error', status: res.status };
    const json = await res.json();
    return { state: 'ok', disableSignup: json.disable_signup === true, emailEnabled: json.external?.email !== false };
  } catch (e) {
    return { state: 'network', message: e?.name === 'AbortError' ? 'timeout' : String(e?.message || e) };
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  const major = Number(versions.node.split('.')[0]);
  console.log(c.bold('\nMCA Wedding Invitation - setup\n'));
  if (major < 20) {
    console.log(c.err(`Node.js ${versions.node} is too old. Install Node.js LTS (20 or newer) from nodejs.org, restart, and run again.`));
    exit(1);
  }
  console.log(c.ok(`Node.js ${versions.node}`));

  const args = parseArgs(argv.slice(2));
  const rl = createInterface({ input: stdin, output: stdout });
  let finished = false;
  rl.on('close', () => {
    if (!finished) {
      console.log(c.err('\nSetup cancelled before finishing. Run it again: node scripts/setup-kit.mjs'));
      exit(1);
    }
  });
  const ask = async (q) => (await rl.question(q)).trim();

  try {
    // 1) Project
    let ref = args.url ? extractProjectRef(args.url) : null;
    while (!isValidRef(ref)) {
      if (args.url && !ref) console.log(c.err('Could not read a Supabase project id from --url.'));
      const v = await ask('\nPaste the address of your Supabase project page (https://supabase.com/dashboard/project/...) or the Project ID: ');
      ref = extractProjectRef(v);
      if (!isValidRef(ref))
        console.log(c.err('Not recognized. Open your project in Supabase and copy the full address from the browser bar (it contains /dashboard/project/).'));
      args.url = undefined;
    }
    console.log(c.ok(`Project: https://${ref}.supabase.co`));

    // 2) Key
    let keyInfo = args.key ? classifyKey(args.key) : { kind: 'empty' };
    while (keyInfo.kind !== 'publishable' && keyInfo.kind !== 'legacy-anon') {
      if (keyInfo.kind === 'secret') {
        console.log(c.err('STOP: this is a SECRET key (sb_secret_ / service_role). It must never be used in this project or shared.'));
        console.log(c.err('If you pasted it anywhere public, rotate it in Supabase: Project Settings > API Keys.'));
      } else if (keyInfo.kind === 'personal-access-token') {
        console.log(c.err('This is a personal access token (sbp_), not the publishable key. Do not use it here.'));
      } else if (keyInfo.kind === 'unknown') {
        console.log(c.err('Unrecognized key. Copy the "Publishable key" (starts with sb_publishable_) from Project Settings > API Keys.'));
      }
      const v = await ask('\nPaste your Supabase PUBLISHABLE key (starts with sb_publishable_): ');
      keyInfo = classifyKey(v);
    }
    if (keyInfo.kind === 'legacy-anon') {
      if (keyInfo.ref && keyInfo.ref !== ref) {
        console.log(c.err(`This legacy anon key belongs to another project (${keyInfo.ref}). Use the key of ${ref}.`));
        exit(1);
      }
      console.log(c.warn('Legacy "anon" key accepted, but Supabase is retiring these keys. Prefer the sb_publishable_ key (Project Settings > API Keys).'));
    } else {
      console.log(c.ok('Publishable key format looks correct.'));
    }

    // 3) GitHub username (optional)
    let githubUser = args.github !== undefined ? normalizeGithubUser(args.github) : undefined;
    while (githubUser === undefined || githubUser === null) {
      if (githubUser === null) console.log(c.err('Invalid GitHub username.'));
      const v = args.yes ? '' : await ask('\nGitHub username (optional, press Enter to skip): ');
      githubUser = normalizeGithubUser(v);
    }
    if (githubUser) console.log(c.ok(`Future site URL: https://${githubUser}.github.io${BASE_PATH}`));

    // 4) Write files
    for (const [p, label] of [
      [ENV_PATH, '.env.local'],
      [MCP_PATH, '.mcp.json'],
    ]) {
      if (await exists(p)) {
        const answer = args.yes ? 'y' : (await ask(`\n${label} already exists. Overwrite it? (y/N): `)).toLowerCase();
        if (answer !== 'y' && answer !== 'yes') {
          console.log(c.warn(`Kept existing ${label}.`));
          continue;
        }
        await copyFile(p, `${p}.bak`);
        console.log(c.info(`Backup saved: ${label}.bak`));
      }
      const content = p === ENV_PATH ? buildEnv({ ref, key: keyInfo.key, githubUser }) : buildMcpJson(ref);
      await writeFile(p, content, 'utf8');
      console.log(c.ok(`Wrote ${label}`));
    }

    // 5) Verify .gitignore protects secrets-bearing files
    try {
      const gi = await readFile(path.join(ROOT, '.gitignore'), 'utf8');
      const needed = ['.env.local', '.mcp.json'];
      const missing = needed.filter((n) => !gi.split(/\r?\n/).some((l) => l.trim() === n || l.trim() === `/${n}`));
      if (missing.length) console.log(c.warn(`.gitignore does not list: ${missing.join(', ')}`));
      else console.log(c.ok('.gitignore protects .env.local and .mcp.json'));
    } catch {
      console.log(c.warn('.gitignore not found.'));
    }

    // 6) Live check
    if (!args.skipCheck) {
      console.log(c.info('\nChecking connection to Supabase...'));
      const r = await checkSupabase(ref, keyInfo.key);
      if (r.state === 'ok') {
        console.log(c.ok('Connected: project URL and key work together.'));
        if (r.disableSignup) console.log(c.ok('Public sign-up is OFF (good).'));
        else
          console.log(
            c.warn('Public sign-up is still ON. Turn it off: Authentication > Sign In / Providers > "Allow new users to sign up" > OFF > Save.'),
          );
        if (!r.emailEnabled) console.log(c.warn('Email provider looks disabled. The owner logs in with email + password, so keep Email enabled.'));
      } else if (r.state === 'bad-key') {
        console.log(c.err(`Supabase rejected the key (HTTP ${r.status}). Check that the key belongs to this project.`));
        exit(2);
      } else if (r.state === 'http-error') {
        console.log(c.warn(`Supabase answered HTTP ${r.status}. If the project was just created, wait 2 minutes and run again.`));
      } else {
        console.log(c.warn(`Could not reach Supabase (${r.message}). Check your internet connection; files were still written.`));
      }
    }

    console.log(c.bold('\nNext steps:'));
    console.log('  1. In this terminal run:   npm run dev');
    console.log(`  2. Open http://localhost:5173${BASE_PATH}`);
    console.log('  3. Only if you use Claude Code: type /mcp -> supabase -> Authenticate.\n');
  } finally {
    finished = true;
    rl.close();
  }
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  main().catch((e) => {
    console.error(c.err(e?.stack || String(e)));
    exit(1);
  });
}
