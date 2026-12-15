/**
 * Photographs scripts/og/card.tsx into the picture WhatsApp shows for the link.
 * Run it again after changing names, texts or the date:  npm run og
 */
import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { createServer } from 'vite';

const root = path.resolve(import.meta.dirname, '..');
const server = await createServer({ root, server: { port: 5199, strictPort: false }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch();
try {
  const { wedding } = await server.ssrLoadModule('/src/config/wedding.ts');
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2 });
  await page.goto(new URL('scripts/og/index.html', server.resolvedUrls.local[0]).href, { waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((image) => image.decode()));
  });
  const picture = await page.locator('.og').screenshot();
  const out = path.join(root, 'public', wedding.images.ogImage);
  await mkdir(path.dirname(out), { recursive: true });
  await sharp(picture)
    .resize(1200, 630, { kernel: 'lanczos3' })
    .jpeg({ quality: 88, mozjpeg: true, chromaSubsampling: '4:4:4' })
    .toFile(out);
  const { size } = await stat(out);
  console.log(`${path.relative(root, out)}  1200x630  ${(size / 1024).toFixed(0)} KB`);
  if (size > 300 * 1024) throw new Error('The preview picture must stay under 300 KB.');
} finally {
  await browser.close();
  await server.close();
}
