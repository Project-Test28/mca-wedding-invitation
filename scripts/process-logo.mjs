/**
 * Builds every logo asset from the REAL club logo (assets/references). Nothing is redrawn:
 * the pixels of the shield come straight from the source photo, only the background is removed.
 *
 * Usage: npm run logo            -> public/brand/* and public/icons/*
 *        npm run logo -- --proof <dir>  also writes a visual proof sheet
 */
import { mkdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const root = path.resolve(import.meta.dirname, '..');
const hd = path.join(root, 'assets/references/logo-hd.png');
const source = existsSync(hd) ? hd : path.join(root, 'assets/references/logo-2.jpg');
const brandDir = path.join(root, 'public/brand');
const iconDir = path.join(root, 'public/icons');

const WORK_WIDTH = 1788; // 4x the 447px source: gives the new mask sub-pixel smooth edges
const WIDTHS = [160, 320, 480, 640];
const GREEN_DEEP = '#024A33';
const IVORY = '#FBF7EE';

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

async function extractLogo() {
  const { data, info } = await sharp(source)
    .flatten({ background: '#ffffff' })
    .resize({ width: WORK_WIDTH, kernel: 'lanczos3' })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const n = w * h;

  // 1. The backdrop is neutral grey, the logo outline is gold: chroma separates them.
  const solid = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = data[i * 3],
      g = data[i * 3 + 1],
      b = data[i * 3 + 2];
    solid[i] = Math.max(r, g, b) - Math.min(r, g, b) > 62 ? 1 : 0;
  }

  // 2. Flood the outside from the borders; everything not reached belongs to the logo.
  const outside = new Uint8Array(n);
  const stack = new Int32Array(n);
  let top = 0;
  const visit = (i) => {
    if (!outside[i] && !solid[i]) {
      outside[i] = 1;
      stack[top++] = i;
    }
  };
  for (let x = 0; x < w; x++) {
    visit(x);
    visit((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    visit(y * w);
    visit(y * w + w - 1);
  }
  while (top) {
    const i = stack[--top];
    const x = i % w;
    if (x > 0) visit(i - 1);
    if (x < w - 1) visit(i + 1);
    if (i >= w) visit(i - w);
    if (i < n - w) visit(i + w);
  }

  // 3. Keep the two real shapes only (shield + upper star); drop JPEG specks.
  const label = new Int32Array(n);
  const sizes = [0];
  for (let s = 0; s < n; s++) {
    if (outside[s] || label[s]) continue;
    const id = sizes.length;
    let size = 0;
    label[s] = id;
    stack[top++] = s;
    while (top) {
      const i = stack[--top];
      size++;
      const x = i % w;
      const go = (j) => {
        if (!outside[j] && !label[j]) {
          label[j] = id;
          stack[top++] = j;
        }
      };
      if (x > 0) go(i - 1);
      if (x < w - 1) go(i + 1);
      if (i >= w) go(i - w);
      if (i < n - w) go(i + w);
    }
    sizes.push(size);
  }
  const keep = new Set(
    sizes
      .map((s, id) => [s, id])
      .sort((a, b) => b[0] - a[0])
      .slice(0, 2)
      .map((e) => e[1]),
  );
  const hard = Buffer.alloc(n);
  for (let i = 0; i < n; i++) hard[i] = keep.has(label[i]) && label[i] ? 255 : 0;

  // 4. Smooth the stair-steps and pull the edge in by a hair to lose the grey fringe.
  const soft = await sharp(hard, { raw: { width: w, height: h, channels: 1 } })
    .blur(4.2)
    .toColourspace('b-w')
    .raw()
    .toBuffer();

  // 5. Bleed clean interior colour outwards so edge pixels carry gold, never backdrop grey.
  const rgb = Buffer.from(data);
  const done = new Uint8Array(n);
  let frontier = [];
  for (let i = 0; i < n; i++) if (soft[i] >= 236) done[i] = 1;
  for (let i = 0; i < n; i++) {
    if (!done[i]) continue;
    const x = i % w;
    if (
      (x > 0 && !done[i - 1]) ||
      (x < w - 1 && !done[i + 1]) ||
      (i >= w && !done[i - w]) ||
      (i < n - w && !done[i + w])
    )
      frontier.push(i);
  }
  for (let pass = 0; pass < 18; pass++) {
    const next = [];
    for (const i of frontier) {
      const x = i % w;
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j < 0 || j >= n || done[j]) continue;
        done[j] = 1;
        rgb[j * 3] = rgb[i * 3];
        rgb[j * 3 + 1] = rgb[i * 3 + 1];
        rgb[j * 3 + 2] = rgb[i * 3 + 2];
        next.push(j);
      }
    }
    frontier = next;
  }

  const rgba = Buffer.alloc(n * 4);
  let minX = w,
    minY = h,
    maxX = 0,
    maxY = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.round(255 * smoothstep(0.46, 0.78, soft[i] / 255));
    rgba[i * 4] = rgb[i * 3];
    rgba[i * 4 + 1] = rgb[i * 3 + 1];
    rgba[i * 4 + 2] = rgb[i * 3 + 2];
    rgba[i * 4 + 3] = a;
    if (a > 8) {
      const x = i % w,
        y = (i / w) | 0;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  return sharp(rgba, { raw: { width: w, height: h, channels: 4 } })
    .extract({ left: minX, top: minY, width: maxX - minX + 1, height: maxY - minY + 1 })
    .png()
    .toBuffer();
}

const master = await extractLogo();
await mkdir(brandDir, { recursive: true });
await mkdir(iconDir, { recursive: true });

const resized = (width) =>
  sharp(master)
    .resize({ width, kernel: 'lanczos3' })
    .sharpen({ sigma: width > 320 ? 0.9 : 0.6, m1: 0.5, m2: 1.2 });

for (const width of WIDTHS) {
  await resized(width)
    .clone()
    .webp({ quality: 88, alphaQuality: 95, effort: 6, smartSubsample: true })
    .toFile(path.join(brandDir, `mca-logo-${width}.webp`));
  await resized(width)
    .clone()
    .png({ compressionLevel: 9, palette: width > 320, quality: 92 })
    .toFile(path.join(brandDir, `mca-logo-${width}.png`));
}

async function icon(size, { background, scale, file }) {
  const logo = await sharp(master)
    .resize({ height: Math.round(size * scale), kernel: 'lanczos3' })
    .sharpen({ sigma: 0.5 })
    .png()
    .toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background } })
    .composite([{ input: logo, gravity: 'centre' }])
    .png({ compressionLevel: 9 })
    .toFile(path.join(iconDir, file));
}
const clear = { r: 0, g: 0, b: 0, alpha: 0 };
await icon(32, { background: clear, scale: 1, file: 'favicon-32.png' });
await icon(48, { background: clear, scale: 1, file: 'favicon-48.png' });
await icon(180, { background: IVORY, scale: 0.76, file: 'apple-touch-icon.png' });
await icon(192, { background: IVORY, scale: 0.8, file: 'icon-192.png' });
await icon(512, { background: IVORY, scale: 0.8, file: 'icon-512.png' });
await icon(512, { background: IVORY, scale: 0.6, file: 'icon-maskable-512.png' }); // 40% safe zone radius

for (const width of WIDTHS) {
  const { size } = await stat(path.join(brandDir, `mca-logo-${width}.webp`));
  const meta = await sharp(path.join(brandDir, `mca-logo-${width}.webp`)).metadata();
  console.log(`mca-logo-${width}.webp  ${meta.width}x${meta.height}  ${(size / 1024).toFixed(1)} KB`);
}

const proofAt = process.argv.indexOf('--proof');
if (proofAt > -1) {
  const dir = process.argv[proofAt + 1];
  const big = await sharp(path.join(brandDir, 'mca-logo-640.webp')).png().toBuffer();
  const { height } = await sharp(big).metadata();
  const panel = (background) =>
    sharp({ create: { width: 700, height: height + 40, channels: 3, background } })
      .composite([{ input: big, left: 30, top: 20 }])
      .png()
      .toBuffer();
  await sharp({ create: { width: 1400, height: height + 40, channels: 3, background: '#fff' } })
    .composite([
      { input: await panel(GREEN_DEEP), left: 0, top: 0 },
      { input: await panel(IVORY), left: 700, top: 0 },
    ])
    .png()
    .toFile(path.join(dir, 'logo-proof.png'));
  const icons = ['favicon-32.png', 'favicon-48.png', 'apple-touch-icon.png', 'icon-192.png', 'icon-maskable-512.png'];
  let left = 10;
  const parts = [];
  for (const f of icons) {
    const b = await sharp(path.join(iconDir, f)).png().toBuffer();
    parts.push({ input: b, left, top: 10 });
    left += (await sharp(b).metadata()).width + 14;
  }
  await sharp({ create: { width: left, height: 532, channels: 3, background: '#8a97a0' } })
    .composite(parts)
    .png()
    .toFile(path.join(dir, 'icons-proof.png'));
}
