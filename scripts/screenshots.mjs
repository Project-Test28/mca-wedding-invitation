/**
 * Real screenshots of the production build.   npm run screenshots
 * The page, the fonts and the Google map are the real ones. Guestbook answers are simulated, so no guest's
 * message ends up in a picture and nothing is written to the database; "-sample" files contain example messages.
 */
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { FakeSupabase } from '../tests/e2e/helpers.ts';
import { npm } from './lib/run.mjs';
import { servePages } from './lib/pages-server.mjs';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'screenshots');
const base = '/mca-wedding-invitation/';
const port = 4181;
const home = `http://localhost:${port}${base}`;

if (
  npm(['run', '--silent', 'build'], {
    cwd: root,
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, VITE_BASE_PATH: base },
  })
)
  process.exit(1);
await servePages({ dir: path.join(root, 'dist'), base, port });
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

const SAMPLES = [
  ['عائلة بن علي', 'بارك الله لكما وبارك عليكما وجمع بينكما في خير. ألف مبروك يا عبد الله، فرحتكم فرحتنا.'],
  ['سمير', 'مبروك يا غالي! دامت أيامكم أفراحًا ومسرات.'],
  ['خالتكم فاطمة', 'أسأل الله أن يرزقكما السعادة والذرية الصالحة، وأن يديم المودة بينكما.'],
  ['جاركم يوسف', 'ألف مبروك، وجعلها الله زيجة العمر.'],
  ['أصدقاء الملعب', 'مبروك للعريس، والفرحة فرحتان هذا الموسم!'],
];
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESKTOP = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 };

const browser = await chromium.launch();
const problems = [];

async function open(device, { samples = false } = {}) {
  const context = await browser.newContext({ ...device, locale: 'ar', timezoneId: 'Africa/Algiers' });
  const page = await context.newPage();
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  page.on('pageerror', (error) => problems.push(error.message));
  const db = new FakeSupabase();
  if (samples) {
    db.seed('approved', SAMPLES.length);
    db.entries.forEach((entry, i) => ([entry.name, entry.message] = SAMPLES[i]));
    db.seed('rejected', 1);
  }
  await db.attach(page, 'https://*.supabase.co/**', /^wss:\/\/[^/]+\.supabase\.co\//);
  return page;
}
const shot = (target, name, options = {}) => target.screenshot({ path: path.join(out, `${name}.png`), ...options });
const ready = (page) => page.evaluate(() => document.fonts.ready.then(() => undefined));

/** Scrolls through once so that everything has appeared and the map is loaded, then returns to the top. */
async function settle(page) {
  await ready(page);
  const { height, step } = await page.evaluate(() => ({
    height: document.documentElement.scrollHeight,
    step: innerHeight / 2,
  }));
  for (let y = 0; y < height; y += step) {
    await page.evaluate((top) => scrollTo({ top, behavior: 'instant' }), y);
    await page.waitForTimeout(250);
  }
  await page.locator('#location').scrollIntoViewIfNeeded();
  await page.locator('.location__placeholder[data-hidden]').waitFor({ state: 'attached', timeout: 60_000 });
  await page.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => {});
  await page.waitForTimeout(6000); // the map draws its tiles
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(600);
}
/**
 * For pictures taller than the screen: what is fixed to the screen would appear in the first part only. The club lines
 * follow the page, and the programme's thread is drawn to its end, as the guest sees them while scrolling.
 */
const unroll = (page) =>
  page.evaluate(() => {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(`.bottom-bar { display: none !important; }
      .invite { position: relative; } .invite .rails { position: absolute; }
      .timeline__drawn { stroke-dashoffset: 0 !important; }`);
    document.adoptedStyleSheets = [sheet];
  });

/** One picture of neighbouring sections. */
async function sections(page, name, ...selectors) {
  const boxes = await Promise.all(selectors.map((selector) => page.locator(selector).boundingBox()));
  const top = Math.min(...boxes.map((box) => box.y));
  const bottom = Math.max(...boxes.map((box) => box.y + box.height));
  await shot(page, name, {
    fullPage: true,
    clip: { x: 0, y: top, width: page.viewportSize().width, height: bottom - top },
  });
}

/** Chromium leaves embedded frames empty outside the screen, so the map is photographed while it is visible. */
async function mapPicture(page) {
  const map = page.locator('.location__map');
  await map.evaluate((element) => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.waitForTimeout(2500);
  const input = await map.screenshot();
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(400);
  return input;
}
/** Puts that picture in its own place in a taller one. */
async function placeMap(page, name, input, top) {
  const file = path.join(out, `${name}.png`);
  const scale = await page.evaluate(() => devicePixelRatio);
  const box = await page.locator('.location__map').boundingBox();
  const picture = await sharp(file)
    .composite([{ input, left: Math.round(box.x * scale), top: Math.round((box.y - top) * scale) }])
    .png()
    .toBuffer();
  await writeFile(file, picture);
}

/** The middle of the burst, frame by frame on a virtual clock, so the picture is always the same moment. */
async function burst(device, name, at) {
  const page = await open(device);
  await page.goto(home, { waitUntil: 'networkidle' });
  await ready(page);
  await page.waitForTimeout(1200);
  await page.evaluate(() => {
    const callbacks = new Map();
    let id = 0;
    let now = performance.now();
    window.requestAnimationFrame = (callback) => (callbacks.set(++id, callback), id);
    window.cancelAnimationFrame = (handle) => callbacks.delete(handle);
    window.advance = (frames) => {
      for (let i = 0; i < frames; i++) {
        now += 1000 / 60;
        const due = [...callbacks.values()];
        callbacks.clear();
        due.forEach((callback) => callback(now));
      }
    };
  });
  await page.locator('.splash__button').click();
  await page.evaluate((frames) => window.advance(frames), Math.round((at * 60) / 1000));
  await page.waitForTimeout(150);
  await shot(page, name);
  await page.context().close();
}

for (const [device, prefix] of [
  [PHONE, 'mobile'],
  [DESKTOP, 'desktop'],
]) {
  const splash = await open(device);
  await splash.goto(home, { waitUntil: 'networkidle' });
  await ready(splash);
  await splash.waitForTimeout(1500);
  await shot(splash, `${prefix}-splash`);
  await splash.context().close();
  await burst(device, `${prefix}-burst`, 620);

  const page = await open(device);
  await page.goto(`${home}?intro=0`);
  await settle(page);
  await shot(page, `${prefix}-homepage`);
  await unroll(page);
  const map = await mapPicture(page);
  await sections(page, `${prefix}-date-countdown`, '.opening', '.countdown');
  await sections(page, `${prefix}-timeline`, '.program');
  await sections(page, `${prefix}-location`, '.location');
  await placeMap(page, `${prefix}-location`, map, (await page.locator('.location').boundingBox()).y);
  await sections(page, `${prefix}-guestbook`, '.guestbook');
  await shot(page, `${prefix}-fullpage`, { fullPage: true });
  await placeMap(page, `${prefix}-fullpage`, map, 0);
  await page.context().close();

  const sample = await open(device, { samples: true });
  await sample.goto(`${home}?intro=0`);
  await settle(sample);
  await unroll(sample);
  await sections(sample, `${prefix}-guestbook-sample`, '.guestbook');
  await sample.goto(`${home}admin/`);
  await ready(sample);
  await sample.waitForTimeout(500);
  await shot(sample, `${prefix}-admin-login`);
  await sample.locator('#admin-email').fill('manager@example.com');
  await sample.locator('input[type=password]').fill('the-right-password');
  await sample.getByRole('button', { name: 'دخول' }).click();
  await sample.locator('.review__card').first().waitFor();
  await sample.waitForTimeout(500);
  await shot(sample, `${prefix}-admin-dashboard-sample`);
  await sample.getByRole('button', { name: 'تغيير كلمة المرور' }).click();
  await sample.waitForTimeout(500);
  await shot(sample, `${prefix}-admin-password-sample`);
  await sample.context().close();
}

const og = path.join(root, 'public/og/og-image.jpg');
const preview = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await preview.goto(`${home}og/og-image.jpg`);
await shot(preview, 'og-image-preview');
await browser.close();
console.log(`screenshots/: done. og image ${((await stat(og)).size / 1024).toFixed(0)} KB`);
if (problems.length) console.log(`console errors:\n${[...new Set(problems)].join('\n')}`);
process.exit(problems.length ? 1 : 0);
