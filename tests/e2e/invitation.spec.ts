import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { wedding } from '../../src/config/wedding';
import { expect, NO_SUPABASE, openInvitation, scrollThrough, test } from './helpers';

const START = Date.parse('2026-12-24T13:00:00+01:00');
const digits = (page: Page) => page.locator('.countdown__value').allInnerTexts();

test.describe('countdown', () => {
  test('counts real days, hours, minutes and seconds', async ({ page }) => {
    await page.clock.install({ time: START - (3 * 86_400 + 4 * 3_600 + 5 * 60 + 30) * 1000 });
    await openInvitation(page);
    await page.clock.pauseAt(START - (3 * 86_400 + 4 * 3_600 + 5 * 60) * 1000);
    await expect.poll(() => digits(page)).toEqual(['03', '04', '05', '00']);
    await page.clock.runFor(1010); // the timer aims a few milliseconds after the full second
    await expect.poll(() => digits(page)).toEqual(['03', '04', '04', '59']);
    await page.clock.runFor(59_000);
    await expect.poll(() => digits(page)).toEqual(['03', '04', '04', '00']);
    await expect(page.locator('.countdown__done')).toHaveCount(0);
  });

  test('reaches zero with a welcome message', async ({ page }) => {
    await page.clock.install({ time: START - 30_000 });
    await openInvitation(page);
    await page.clock.pauseAt(START - 2_000);
    await expect.poll(() => digits(page)).toEqual(['00', '00', '00', '02']);
    await page.clock.runFor(2_100);
    await expect.poll(() => digits(page)).toEqual(['00', '00', '00', '00']);
    await expect(page.getByText('حان موعد الفرح — أهلًا بكم')).toBeVisible();
  });

  test('never shows negative numbers afterwards', async ({ page }) => {
    await page.clock.install({ time: START + 40 * 86_400_000 });
    await openInvitation(page);
    await expect.poll(() => digits(page)).toEqual(['00', '00', '00', '00']);
    await expect(page.getByText('حان موعد الفرح — أهلًا بكم')).toBeVisible();
  });
});

test('shows the approved names, verse, date and programme', async ({ page }) => {
  await openInvitation(page);
  await expect(page).toHaveTitle('دعوة زفاف عبد الله كلكولي');
  await expect(page.locator('.hero__groom')).toHaveText('عبد الله كلكولي');
  await expect(page.locator('.hero__bride')).toHaveText('الاسم سرّ من أسرار الدولة');
  // The verse against the config, and the config against the owner's text: tests/unit/config.test.ts
  expect(await page.locator('.hero__verse p').evaluate((verse) => verse.textContent)).toBe(wedding.texts.verse);
  await expect(page.locator('.hero__verse cite')).toHaveText('[الروم: 21]');
  for (const text of ['الخميس', '24', 'ديسمبر 2026'])
    await expect(page.locator('.date').getByText(text, { exact: true })).toBeVisible();
  await expect(page.locator('a[href*="admin"]')).toHaveCount(0);
  await expect(page.locator('.timeline__time')).toHaveText(['13:00', '15:00', '17:00']);
  await expect(page.locator('.timeline__card h3')).toHaveText(['وصول المعازيم', 'وصول العروس', 'مأدبة العشاء']);
  await expect(page.locator('.timeline__card p').last()).toHaveText('نتشارك المائدة في أجواء عائلية دافئة');
  await expect(page.locator('.timeline__node svg')).toHaveCount(3);
  await expect(page.locator('body')).not.toContainText(/بداية الحفل|كتب الكتاب|مساءً/);
});

test('map and buttons use the exact place', async ({ page, browserName, isMobile }) => {
  await openInvitation(page);
  await expect(page.locator('iframe')).toHaveCount(0); // loaded only when near
  await page.locator('#location').scrollIntoViewIfNeeded();
  await expect(page.locator('iframe')).toHaveAttribute(
    'src',
    /^https:\/\/(maps|www)\.google\.com\/maps\?q=35\.675354,4\.038839&.*output=embed/,
  );
  const show = page.getByRole('link', { name: 'عرض الموقع على Google Maps' });
  await expect(show).toHaveAttribute('href', 'https://maps.app.goo.gl/ozzwxnNdPbkCnXZH6');
  await expect(show).toHaveAttribute('rel', /noopener/);
  await expect(page.getByRole('link', { name: 'الحصول على الاتجاهات' })).toHaveAttribute(
    'href',
    'https://www.google.com/maps/dir/?api=1&destination=35.675354,4.038839',
  );
  const iphone = browserName === 'webkit' && isMobile;
  await expect(page.locator('a[href*="maps.apple.com"]')).toHaveCount(iphone ? 1 : 0);
});

test('share button opens the system sheet with the link', async ({ page }) => {
  await page.addInitScript(() => {
    const share = async (data: ShareData) => void ((window as unknown as { shared: ShareData }).shared = data);
    Object.defineProperty(navigator, 'share', { configurable: true, value: share });
  });
  await openInvitation(page);
  await page.getByRole('button', { name: 'مشاركة الدعوة' }).click();
  const shared = () => page.evaluate(() => (window as unknown as { shared?: ShareData }).shared ?? {});
  await expect.poll(shared).toMatchObject({
    title: 'دعوة زفاف عبد الله كلكولي',
    url: 'http://localhost:4173/mca-wedding-invitation/',
  });
});

test('without a share sheet the link is copied and confirmed', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'share', { configurable: true, value: undefined }));
  await openInvitation(page);
  await page.getByRole('button', { name: 'مشاركة الدعوة' }).click();
  await expect(page.getByText('تم نسخ رابط الدعوة')).toBeVisible();
  const whatsapp = new URL((await page.locator('a[href^="https://wa.me"]').getAttribute('href'))!);
  expect(whatsapp.searchParams.get('text')).toContain('http://localhost:4173/mca-wedding-invitation/');
});

test('bottom bar leads to each section on phones only', async ({ page, isMobile }) => {
  await openInvitation(page);
  const bar = page.locator('.bottom-bar');
  if (!isMobile) return expect(bar).toBeHidden();
  for (const [label, id] of [
    ['البرنامج', 'program'],
    ['الموقع', 'location'],
    ['التهاني', 'guestbook'],
  ] as const) {
    await bar.getByRole('link', { name: label }).click();
    await expect
      .poll(() => page.locator(`#${id}`).evaluate((element) => Math.abs(element.getBoundingClientRect().top)))
      .toBeLessThan(30);
  }
});

test.describe('guestbook', () => {
  const name = (page: Page) => page.locator('#guest-name');
  const message = (page: Page) => page.locator('#guest-message');
  const send = (page: Page) => page.getByRole('button', { name: 'إرسال التهنئة' }).click();

  test('explains mistakes in Arabic and sends nothing', async ({ page, db }) => {
    await openInvitation(page);
    await send(page);
    await expect(name(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(message(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(name(page)).toBeFocused();
    await name(page).fill('سمير');
    await message(page).fill('زوروا موقعي www.example.com');
    await page.waitForTimeout(3100);
    await send(page);
    await expect(message(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#guestbook').getByText(/روابط/)).toBeVisible();
    expect(db.inserts).toEqual([]);
  });

  test('publishes a message at once, on top of the list', async ({ page, db }) => {
    db.seed('approved', 4);
    await openInvitation(page);
    await name(page).fill('  سمير   بن علي ');
    await message(page).fill('ألف مبروك​ للعروسين!  ');
    await page.waitForTimeout(3100);
    await send(page);
    await expect(page.getByText('شكرًا لك! نُشرت تهنئتك', { exact: true })).toBeVisible();
    expect(db.inserts).toEqual([{ name: 'سمير بن علي', message: 'ألف مبروك للعروسين!' }]);
    await expect(name(page)).toHaveValue('');
    await expect(message(page)).toHaveValue('');
    const top = page.locator('.entry').first();
    await expect(top.locator('.entry__message')).toHaveText('ألف مبروك للعروسين!');
    await expect(top.locator('.entry__name')).toHaveText('سمير بن علي');
    await expect(top.locator('.entry__place')).toHaveText('التهنئة رقم 5');
    await expect(top).toBeInViewport();
    await expect(page.locator('.entry[data-own]')).toHaveCount(1); // only the guest's own message is highlighted
    await expect(top).toHaveAttribute('data-own', 'true');
    await expect(page.locator('#guestbook')).not.toContainText(/مراجع|موافق/);
    await page.reload();
    await page.locator('#guestbook').scrollIntoViewIfNeeded();
    await expect(page.locator('.entry__message').first()).toHaveText('ألف مبروك للعروسين!');
    await expect(page.locator('.entry[data-own]')).toHaveCount(0);
  });

  test('the very first guest gets the golden badge', async ({ page, db }) => {
    await openInvitation(page);
    await expect(page.locator('.podium__place[data-empty]')).toHaveCount(3);
    await name(page).fill('أول ضيف');
    await message(page).fill('ألف مبروك للعروسين');
    await page.waitForTimeout(3100);
    await send(page);
    await expect(page.locator('.entry .entry__place')).toHaveText(['أول تهنئة']);
    await expect(page.locator('.podium__place[data-place="1"] .podium__name')).toHaveText('أول ضيف');
    await expect(page.locator('.podium__place[data-empty]')).toHaveCount(2);
    expect(db.entries).toHaveLength(1);
  });

  test('other guests see a new message without reloading, and a deleted one disappears', async ({ page, db }) => {
    db.seed('approved', 4);
    await openInvitation(page);
    expect(db.listening).toBe(0); // no connection before the section is on the screen
    await page.locator('.guestbook__list').scrollIntoViewIfNeeded();
    await expect.poll(() => db.listening).toBe(1);
    await expect(page.locator('.entry')).toHaveCount(4);
    db.receive('زائر آخر', 'رسالة من هاتف آخر');
    await expect(page.locator('.entry').first()).toContainText('رسالة من هاتف آخر');
    await expect(page.locator('.entry__place').first()).toHaveText('التهنئة رقم 5');
    await expect(page.locator('.entry[data-own]')).toHaveCount(0);
    db.remove(({ name: guest }) => guest === 'ضيف 4'); // the oldest one: everybody moves up one place
    await expect(page.locator('.entry__place')).toHaveText(['التهنئة رقم 4', 'ثالث تهنئة', 'ثاني تهنئة', 'أول تهنئة']);
    await expect(page.locator('.podium__name')).toHaveText(['ضيف 3', 'ضيف 2', 'ضيف 1']);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await expect.poll(() => db.listening).toBe(0);
  });

  test('where live connections are blocked, the list refreshes every 30 seconds while it is on the screen', async ({
    page,
    db,
  }) => {
    db.realtime = false;
    db.seed('approved', 2);
    const start = Date.now();
    await page.clock.install({ time: start });
    await openInvitation(page);
    await page.locator('.guestbook__list').scrollIntoViewIfNeeded();
    await expect(page.locator('.entry')).toHaveCount(2);
    await page.clock.pauseAt(start + 60_000); // from here on, only the test moves the clock
    // Every refresh asks twice: for the newest messages and for the first three.
    const passRefresh = async () => {
      const asked = db.reads;
      while (db.reads < asked + 2) {
        await page.clock.runFor(1_000);
        await page.waitForTimeout(30); // the question travels outside the page's clock
      }
    };
    await passRefresh(); // may still belong to the jump of the clock above
    await passRefresh(); // the next one is now 30 seconds away
    db.receive('زائر آخر', 'رسالة من هاتف آخر');
    await page.clock.runFor(27_000);
    await expect(page.locator('.entry')).toHaveCount(2);
    await page.clock.runFor(4_000);
    await expect(page.locator('.entry')).toHaveCount(3);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await expect(page.locator('.guestbook__list')).not.toBeInViewport();
    await page.clock.runFor(1_000);
    const asked = db.reads;
    await page.clock.runFor(95_000);
    expect(db.reads).toBe(asked);
  });

  test('stops robots: too fast, or the hidden field is filled', async ({ page, db }) => {
    // The page clock stands still, so the result does not depend on how fast this computer types.
    const start = Date.now();
    await page.clock.install({ time: start });
    await openInvitation(page);
    await page.clock.pauseAt(start + 60_000);
    await page.reload();
    const warning = page.getByText('انتظر لحظة ثم أعد الإرسال من فضلك.');
    const trap = (value: string) =>
      page.locator('#guest-website').evaluate((input: HTMLInputElement, text) => void (input.value = text), value);
    await name(page).fill('روبوت');
    await message(page).fill('رسالة سريعة جدًا');
    await send(page);
    await expect(warning).toBeVisible();
    await page.clock.runFor(3100);
    await trap('spam');
    await send(page);
    await page.waitForTimeout(300);
    await expect(warning).toBeVisible();
    expect(db.inserts).toEqual([]);
    await trap('');
    await page.clock.runFor(3100);
    await send(page);
    await expect.poll(() => db.inserts.length).toBe(1); // a real guest who was simply quick gets through
  });

  test('shows the rate limit and network errors, and keeps the text', async ({ page, db, expectedErrors }) => {
    expectedErrors.push(/429|Failed to load|internet|ERR_|access control|Load/i);
    db.insertError = { status: 429, body: { code: 'PT429', message: 'RATE_LIMIT', details: null, hint: null } };
    await openInvitation(page);
    await name(page).fill('سمير');
    await message(page).fill('ألف مبروك للعروسين');
    await page.waitForTimeout(3100);
    await send(page);
    await expect(page.getByText(/أرسلت عدة تهانٍ/)).toBeVisible();
    await expect(message(page)).toHaveValue('ألف مبروك للعروسين');
    db.offline = true;
    await send(page);
    await expect(page.getByText(/تعذّر إرسال التهنئة/)).toBeVisible();
    await expect(message(page)).toHaveValue('ألف مبروك للعروسين');
  });

  test('lists published messages as plain text, numbered, newest first, page by page', async ({ page, db }) => {
    db.seed('approved', 12);
    db.seed('rejected', 2, 'رسالة مخفية');
    db.entries[0]!.message = '<img src=x onerror="document.title=1"> مبروك';
    await openInvitation(page);
    await page.locator('#guestbook').scrollIntoViewIfNeeded();
    await expect(page.locator('.entry__message').first()).toHaveText('<img src=x onerror="document.title=1"> مبروك');
    await expect(page.locator('.entry img')).toHaveCount(0);
    const places = page.locator('.entry__place');
    const numbers = [12, 11, 10, 9, 8, 7, 6, 5, 4].map((n) => `التهنئة رقم ${n}`);
    await expect(places).toHaveText([...numbers, 'ثالث تهنئة']);
    await expect(page.getByRole('heading', { name: 'أوائل المهنّئين' })).toBeVisible();
    await expect(page.locator('.podium__label')).toHaveText(['أول تهنئة', 'ثاني تهنئة', 'ثالث تهنئة']);
    await expect(page.locator('.podium__name')).toHaveText(['ضيف 12', 'ضيف 11', 'ضيف 10']);
    await page.getByRole('button', { name: 'عرض المزيد' }).click();
    await expect(places).toHaveText([...numbers, 'ثالث تهنئة', 'ثاني تهنئة', 'أول تهنئة']);
    await expect(page.getByRole('button', { name: 'عرض المزيد' })).toHaveCount(0);
    await expect(page.getByText('رسالة مخفية')).toHaveCount(0);

    // Gold, green and red: the middle of each badge tells its colour.
    const tone = (place: number) =>
      page.locator(`.entry__place[data-place="${place}"]`).evaluate((badge) => getComputedStyle(badge).backgroundImage);
    expect(new Set([await tone(1), await tone(2), await tone(3)]).size).toBe(3);
  });

  test('has a friendly empty state', async ({ page }) => {
    await openInvitation(page);
    await page.locator('#guestbook').scrollIntoViewIfNeeded();
    await expect(page.getByText(/كن أول من/)).toBeVisible();
  });

  test('says so when Supabase is not connected', async ({ page }) => {
    await openInvitation(page, `${NO_SUPABASE}?intro=0`);
    await expect(page.locator('#guestbook').getByText(/غير متاح/)).toBeVisible();
    await expect(page.locator('form')).toHaveCount(0);
  });
});

test('has no accessibility violations', async ({ page, db }) => {
  db.seed('approved', 2);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  await page.waitForTimeout(600);
  const scan = async () => {
    const { violations } = await new AxeBuilder({ page }).exclude('iframe').analyze();
    return violations.map(
      (v) => `${v.id}: ${v.nodes.map((n) => `${n.target} ${n.any[0]?.message ?? ''}`).join(' | ')}`,
    );
  };
  expect(await scan()).toEqual([]);
  await openInvitation(page);
  await scrollThrough(page);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(600);
  expect(await scan()).toEqual([]);
});
