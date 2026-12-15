/**
 * The same journey a guest makes, on the real build and the real database:
 *   node tests/rls/ui-flow.mjs submit <name>    fills in the form and sends it
 *   node tests/rls/ui-flow.mjs look <name>      says whether the message is visible on the page
 * Between the two, the message is checked and approved in SQL. Needs `npm run build` first.
 */
import path from 'node:path';
import { chromium } from 'playwright';
import { servePages } from '../../scripts/lib/pages-server.mjs';

const [step, name] = process.argv.slice(2);
if (!['submit', 'look'].includes(step) || !name?.startsWith('TEST-'))
  throw new Error('usage: ui-flow.mjs submit|look TEST-name');
const base = '/mca-wedding-invitation/';
await servePages({ dir: path.resolve(import.meta.dirname, '../../dist'), base, port: 4180 });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'ar' });
page.on('console', (message) => message.type() === 'error' && console.log('console error:', message.text()));
await page.goto(`http://localhost:4180${base}?intro=0`);
await page.locator('#guestbook').scrollIntoViewIfNeeded();
if (step === 'submit') {
  await page.locator('#guest-name').fill(name);
  await page.locator('#guest-message').fill('TEST- ألف مبروك للعروسين، رسالة اختبار تُحذف بعد قليل.');
  await page.waitForTimeout(3200);
  await page.getByRole('button', { name: 'إرسال التهنئة' }).click();
  await page.getByText('وصلت تهنئتك').waitFor({ timeout: 10_000 });
  console.log('submitted, thank-you message shown');
  await page.reload();
  await page.locator('#guestbook').scrollIntoViewIfNeeded();
}
await page.locator('.entries:not([aria-busy]), .notice').first().waitFor({ timeout: 10_000 });
console.log(`"${name}" visible on the page:`, (await page.getByText(name).count()) > 0);
await browser.close();
process.exit(0);
