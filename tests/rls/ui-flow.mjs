/**
 * The journey of one guest on the real build and the real database, seen by a second guest with the page open:
 *   node tests/rls/ui-flow.mjs send TEST-name    sends one message; the other page must show it without a reload
 *   node tests/rls/ui-flow.mjs look TEST-name    says whether the message is on the page
 * THE MESSAGE IS ONLINE AT ONCE. Delete it immediately afterwards with database/cleanup-test-data.sql, then use "look".
 * Needs `npm run build` first.
 */
import path from 'node:path';
import { chromium } from 'playwright';
import { servePages } from '../../scripts/lib/pages-server.mjs';

const [step, name] = process.argv.slice(2);
if (!['send', 'look'].includes(step) || !name?.startsWith('TEST-'))
  throw new Error('usage: ui-flow.mjs send|look TEST-name');
const base = '/mca-wedding-invitation/';
await servePages({ dir: path.resolve(import.meta.dirname, '../../dist'), base, port: 4180 });
const browser = await chromium.launch();

/** Opens the guestbook in a browser of its own, and follows its live connection. */
async function guest(who) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ar' });
  const page = await context.newPage();
  page.on('console', (message) => message.type() === 'error' && console.log(`${who}: console error:`, message.text()));
  const listening = new Promise((resolve) => {
    page.on('websocket', (socket) =>
      socket.on(
        'framereceived',
        ({ payload }) => String(payload).includes('Subscribed to PostgreSQL') && resolve(true),
      ),
    );
    setTimeout(() => resolve(false), 15_000);
  });
  await page.goto(`http://localhost:4180${base}?intro=0`);
  await page.locator('.guestbook__list').scrollIntoViewIfNeeded();
  await page.locator('.entries:not([aria-busy]), .notice').first().waitFor({ timeout: 15_000 });
  return { page, listening };
}

let ok = true;
const watcher = await guest('watcher');
if (step === 'send') {
  const sender = await guest('sender');
  console.log('watcher is connected to Realtime:', await watcher.listening);
  await sender.page.locator('#guest-name').fill(name);
  await sender.page.locator('#guest-message').fill('TEST- رسالة اختبار تُحذف بعد لحظات.');
  await sender.page.waitForTimeout(3200);
  const seen = watcher.page.getByText(name).first().waitFor({ timeout: 12_000 });
  const start = Date.now();
  await sender.page.getByRole('button', { name: 'إرسال التهنئة' }).click();
  await sender.page.getByText('شكرًا لك! نُشرت تهنئتك').waitFor({ timeout: 10_000 });
  const first = sender.page.locator('.entry').first();
  await first.locator('.entry__place').waitFor({ timeout: 10_000 });
  console.log('sender: thanked, first in the list:', (await first.innerText()).includes(name));
  console.log('sender: badge:', (await first.locator('.entry__place').innerText()).trim());
  ok = await seen.then(
    () => true,
    () => false,
  );
  // Without a live connection the page refreshes after 30 seconds, so 12 seconds prove Realtime.
  console.log(`watcher: saw it without a reload: ${ok}${ok ? `, ${Date.now() - start} ms after the click` : ''}`);
} else {
  console.log(`"${name}" visible on the page:`, (await watcher.page.getByText(name).count()) > 0);
}
await browser.close();
process.exit(ok ? 0 : 1);
