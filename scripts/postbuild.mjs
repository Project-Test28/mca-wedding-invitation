/**
 * Finishes the production build:
 * 1. Puts the opening screen into index.html, so guests see it before any script has loaded.
 * 2. GitHub Pages has no server-side routing: every address gets a real file, plus 404.html for the rest.
 *    Admin copies get their own "noindex,nofollow", independent of the site setting.
 */
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'vite';

const root = path.resolve(import.meta.dirname, '..');
const out = path.resolve(root, process.env.OUT_DIR || 'dist');
const temporary = path.join(root, 'node_modules/.prerender');
const EMPTY_ROOT = '<div id="root"></div>';

const html = await readFile(path.join(out, 'index.html'), 'utf8');
const admin = html.replace(/<meta name="robots"[^>]*>/, '<meta name="robots" content="noindex,nofollow">');
if (!admin.includes('noindex,nofollow')) throw new Error('postbuild: robots meta tag not found');
if (!html.includes(EMPTY_ROOT)) throw new Error('postbuild: empty root element not found');

await build({
  root,
  logLevel: 'warn',
  build: { ssr: 'src/prerender.tsx', outDir: temporary, emptyOutDir: true, copyPublicDir: false },
});
const { render } = await import(pathToFileURL(path.join(temporary, 'prerender.js')).href);
const opening = render();
await rm(temporary, { recursive: true, force: true });
if (!opening.includes('data-testid="splash"')) throw new Error('postbuild: the opening screen was not rendered');
if (/ style="/.test(opening)) throw new Error('postbuild: inline styles are blocked by the Content-Security-Policy');

await writeFile(
  path.join(out, 'index.html'),
  html.replace(EMPTY_ROOT, () => `<div id="root">${opening}</div>`),
);
await writeFile(path.join(out, '404.html'), html);
for (const route of ['admin', 'admin/set-password']) {
  await mkdir(path.join(out, route), { recursive: true });
  await writeFile(path.join(out, route, 'index.html'), admin);
}
await writeFile(path.join(out, '.nojekyll'), '');
console.log(
  `postbuild: opening screen (${(opening.length / 1024).toFixed(0)} KB), 404.html, admin/, admin/set-password/, .nojekyll`,
);
