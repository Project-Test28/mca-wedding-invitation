/**
 * Builds and serves the site for Playwright, without touching the real Supabase project:
 *   4173  fake Supabase address (every request is answered by the tests), GitHub Pages rules
 *   4174  no Supabase settings at all, GitHub Pages rules
 *   4175  the same build as 4173 through `vite preview`
 */
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { build, preview } from 'vite';
import { servePages } from './lib/pages-server.mjs';

const root = path.resolve(import.meta.dirname, '..');
const base = '/mca-wedding-invitation/';

async function bundle(outDir, env) {
  Object.assign(process.env, { VITE_BASE_PATH: base, VITE_SITE_URL: `http://localhost:4173${base}`, ...env });
  await build({ root, logLevel: 'warn', build: { outDir, emptyOutDir: true } });
  const { status } = spawnSync(process.execPath, [path.join(root, 'scripts/postbuild.mjs')], {
    env: { ...process.env, OUT_DIR: path.join(root, outDir) },
    stdio: 'inherit',
  });
  if (status) process.exit(status);
}

await bundle('dist-noenv', { VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '' });
await bundle('dist-e2e', {
  VITE_SUPABASE_URL: 'https://e2e-test.supabase.co',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_e2e_not_a_real_key',
});
await preview({ root, preview: { port: 4175, strictPort: true }, build: { outDir: 'dist-e2e' } });
await servePages({ dir: path.join(root, 'dist-noenv'), base, port: 4174 });
await servePages({ dir: path.join(root, 'dist-e2e'), base, port: 4173 }); // last: Playwright waits for this one
console.log('e2e servers ready');
