import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, fakeJwt, NO_SUPABASE, OWNER, signIn, test, VITE_PREVIEW } from './helpers';

const STRONG = 'Wedding-Night-2026!';
const passwordField = (page: Page) => page.getByLabel('كلمة المرور', { exact: true });
const emailField = (page: Page) => page.getByLabel('البريد الإلكتروني');
const enter = (page: Page) => page.getByRole('button', { name: 'دخول' });
const cards = (page: Page) => page.locator('.review__card');
const heading = (page: Page) => page.getByRole('heading', { level: 2 });
const hiddenFilter = (page: Page) => page.getByRole('button', { name: /مخفية سابقًا/ });

test.describe('sign-in', () => {
  test('starts empty, lets the browser remember the address, and has no recovery link', async ({ page }) => {
    await page.goto('admin');
    await expect(emailField(page)).toHaveValue('');
    await expect(emailField(page)).toHaveAttribute('autocomplete', 'username');
    await expect(emailField(page)).toHaveAttribute('name', 'email');
    await expect(passwordField(page)).toHaveAttribute('autocomplete', 'current-password');
    expect(await page.content()).not.toMatch(/[\w.+-]+@[\w-]+\.[a-z]{2,}/i);
    await expect(passwordField(page)).toHaveValue('');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex,nofollow');
    await expect(page.getByRole('button', { name: 'نسيت كلمة المرور؟' })).toHaveCount(0);
    await expect(page.getByText('نسيت كلمة المرور؟ راجع دليل المالك.')).toBeVisible();
    await passwordField(page).fill('secret');
    await page.getByRole('button', { name: 'إظهار كلمة المرور' }).click();
    await expect(passwordField(page)).toHaveAttribute('type', 'text');
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => v.id)).toEqual([]);
  });

  test('refuses wrong details without saying which one is wrong', async ({ page, expectedErrors }) => {
    expectedErrors.push(/400/);
    await page.goto('admin');
    await enter(page).click();
    await expect(page.getByText('اكتب البريد وكلمة المرور.')).toBeVisible();
    await passwordField(page).fill('wrong-password');
    await enter(page).click();
    await expect(page.getByText('اكتب البريد وكلمة المرور.')).toBeVisible();
    await emailField(page).fill(OWNER);
    await enter(page).click();
    await expect(page.getByText('البريد أو كلمة المرور غير صحيحة.')).toBeVisible();
    await expect(page.locator('.review__card')).toHaveCount(0);
  });

  test('sends away an account that is not an administrator', async ({ page, db }) => {
    db.isAdmin = false;
    db.seed('approved', 1);
    await page.goto('admin');
    await emailField(page).fill(OWNER);
    await passwordField(page).fill('the-right-password');
    await enter(page).click();
    await expect(page.getByText('هذا الحساب لا يملك صلاحية الإدارة.')).toBeVisible();
    await expect(page.locator('.review__card')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('mca-wedding-auth'))).toBeNull();
  });
});

test.describe('dashboard', () => {
  test.beforeEach(async ({ db }) => {
    db.seed('approved', 5);
    db.seed('rejected', 1, 'رسالة مخفية');
  });

  test('lists every published message, newest first, with its number and one action only', async ({ page }) => {
    await signIn(page);
    await expect(heading(page)).toHaveText('التهاني المنشورة 5');
    await expect(cards(page).locator('.entry__name')).toHaveText(['ضيف 1', 'ضيف 2', 'ضيف 3', 'ضيف 4', 'ضيف 5']);
    await expect(cards(page).locator('.review__place')).toHaveText([5, 4, 3, 2, 1].map((n) => `التهنئة رقم ${n}`));
    await expect(cards(page).getByRole('button')).toHaveText(Array(5).fill('حذف'));
    await expect(page.getByRole('button', { name: /قبول|رفض/ })).toHaveCount(0);
    await expect(page.getByText(/مراجعة/)).toHaveCount(0);
  });

  test('deletes after a confirmation, and the numbers follow', async ({ page, db }) => {
    await signIn(page);
    const third = cards(page).filter({ hasText: 'ضيف 3' });
    const dialog = page.getByRole('dialog', { name: 'حذف التهنئة نهائيًا؟' });
    await third.getByRole('button', { name: 'حذف' }).click();
    await expect(dialog).toContainText('ضيف 3');
    await dialog.getByRole('button', { name: 'إلغاء' }).click();
    await expect(dialog).toHaveCount(0);
    expect(db.entries).toHaveLength(6);
    await third.getByRole('button', { name: 'حذف' }).click();
    await dialog.getByRole('button', { name: 'حذف' }).click();
    await expect(page.getByText('حُذفت التهنئة نهائيًا', { exact: true })).toBeVisible();
    await expect(heading(page)).toHaveText('التهاني المنشورة 4');
    await expect(cards(page).locator('.review__place')).toHaveText([4, 3, 2, 1].map((n) => `التهنئة رقم ${n}`));
    expect(db.entries.map(({ name }) => name)).toEqual(['ضيف 1', 'ضيف 2', 'ضيف 4', 'ضيف 5', 'ضيف 6']);
  });

  test('keeps messages refused in the past behind a small filter, where they can be deleted', async ({ page, db }) => {
    await signIn(page);
    await expect(cards(page)).toHaveCount(5);
    await expect(page.getByText('رسالة مخفية')).toHaveCount(0);
    await expect(hiddenFilter(page)).toHaveAttribute('aria-pressed', 'false');
    await hiddenFilter(page).click();
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page)).toContainText('رسالة مخفية');
    await expect(cards(page).locator('.review__place')).toHaveCount(0);
    await cards(page).getByRole('button', { name: 'حذف' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'حذف' }).click();
    await expect(page.getByText('لا توجد تهانٍ مخفية.')).toBeVisible();
    await hiddenFilter(page).click();
    await expect(cards(page)).toHaveCount(5);
    await expect(hiddenFilter(page)).toHaveCount(0); // nothing left to filter
    expect(db.entries.map(({ status }) => status)).toEqual(Array(5).fill('approved'));
  });

  test('loads long lists in parts', async ({ page, db }) => {
    db.seed('approved', 20);
    await signIn(page);
    await expect(cards(page)).toHaveCount(20);
    await page.getByRole('button', { name: 'عرض المزيد' }).click();
    await expect(cards(page)).toHaveCount(25);
    await expect(cards(page).locator('.review__place').last()).toHaveText('التهنئة رقم 1');
    await expect(page.getByRole('button', { name: 'عرض المزيد' })).toHaveCount(0);
  });

  test('puts everything back when the database refuses', async ({ page, db }) => {
    db.refuseChanges = true;
    await signIn(page);
    await cards(page).first().getByRole('button', { name: 'حذف' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'حذف' }).click();
    await expect(page.getByText('تعذّر تنفيذ الإجراء، ولم يتغير شيء. أعد المحاولة.')).toBeVisible();
    await expect(cards(page)).toHaveCount(5);
    await expect(heading(page)).toHaveText('التهاني المنشورة 5');
    expect(db.entries).toHaveLength(6);
  });

  test('changes the password without any e-mail', async ({ page, db, expectedErrors }) => {
    expectedErrors.push(/401|422/);
    await signIn(page);
    await page.getByRole('button', { name: 'تغيير كلمة المرور' }).click();
    const dialog = page.getByRole('dialog', { name: 'تغيير كلمة المرور' });
    const save = async (first: string, second: string) => {
      await dialog.getByLabel('كلمة المرور الجديدة').fill(first);
      await dialog.getByLabel('تأكيد كلمة المرور').fill(second);
      await dialog.getByRole('button', { name: 'حفظ كلمة المرور' }).click();
    };
    await save('short', 'short');
    await expect(dialog.getByText('كلمة المرور قصيرة، اكتب 12 حرفًا على الأقل.')).toBeVisible();
    await save(STRONG, `${STRONG}?`);
    await expect(dialog.getByText('كلمتا المرور غير متطابقتين.')).toBeVisible();
    await expect(dialog.getByText('قوة كلمة المرور: قوية')).toBeVisible();
    expect(db.newPassword).toBeNull();
    db.passwordError = {
      status: 401,
      body: { code: 'reauthentication_needed', message: 'Password update requires reauthentication' },
    };
    await save(STRONG, STRONG);
    await expect(dialog.getByText('لأسباب أمنية، سجّل الخروج ثم ادخل من جديد وأعد المحاولة.')).toBeVisible();
    db.passwordError = null;
    await save(STRONG, STRONG);
    await expect(page.getByText('تم تغيير كلمة المرور')).toBeVisible();
    await expect(dialog).toHaveCount(0);
    expect(db.newPassword).toBe(STRONG);
  });

  test('stays signed in after a refresh, until signing out', async ({ page }) => {
    await signIn(page);
    await page.reload();
    await expect(cards(page)).toHaveCount(5);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => v.id)).toEqual([]);
    await page.getByRole('button', { name: 'تسجيل الخروج' }).click();
    await expect(enter(page)).toBeVisible();
    await page.reload();
    await expect(enter(page)).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('mca-wedding-auth'))).toBeNull();
  });
});

test.describe('set-password page', () => {
  for (const type of ['recovery', 'invite']) {
    test(`accepts a ${type} link`, async ({ page, db }) => {
      const token = fakeJwt('11111111-1111-4111-8111-111111111111');
      await page.goto(
        `admin/set-password/#access_token=${token}&expires_in=3600&refresh_token=fake&token_type=bearer&type=${type}`,
      );
      await page.getByLabel('كلمة المرور الجديدة').fill(STRONG);
      await page.getByLabel('تأكيد كلمة المرور').fill(STRONG);
      await page.getByRole('button', { name: 'حفظ كلمة المرور' }).click();
      await expect(page.getByRole('link', { name: 'الذهاب إلى إدارة التهاني' })).toBeVisible();
      expect(db.newPassword).toBe(STRONG);
    });
  }

  test('explains an expired link', async ({ page }) => {
    await page.goto('admin/set-password/#error=access_denied&error_code=otp_expired&error_description=expired');
    await expect(page.getByText('الرابط غير صالح أو انتهت صلاحيته.')).toBeVisible();
  });
});

test.describe('addresses on static hosting', () => {
  for (const [server, root] of [
    ['GitHub Pages rules', ''],
    ['vite preview', VITE_PREVIEW],
  ] as const) {
    test(`/admin opens directly and survives a refresh (${server})`, async ({ page }) => {
      const response = await page.goto(`${root}admin`);
      expect(response?.status()).toBe(200);
      await expect(enter(page)).toBeVisible();
      await page.reload();
      await expect(enter(page)).toBeVisible();
    });
  }

  test('unknown addresses get a real 404 page', async ({ page, expectedErrors }) => {
    expectedErrors.push(/404/);
    const response = await page.goto('no/such/page');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'هذه الصفحة غير موجودة' })).toBeVisible();
    await page.getByRole('link', { name: 'الذهاب إلى الدعوة' }).click();
    await expect(page.getByTestId('splash')).toBeVisible();
  });

  test('visitors never download the admin code', async ({ page }) => {
    const scripts: string[] = [];
    page.on('request', (request) => {
      if (request.resourceType() === 'script') scripts.push(request.url());
    });
    await page.goto('?intro=0');
    await page.waitForLoadState('networkidle');
    expect(scripts.length).toBeGreaterThan(0);
    expect(scripts.filter((url) => /AdminApp|Dashboard/i.test(url))).toEqual([]);
  });

  test('explains itself when Supabase is not connected', async ({ page }) => {
    await page.goto(`${NO_SUPABASE}admin/`);
    await expect(page.getByText('لوحة الإدارة غير متاحة، لأن الموقع غير مربوط بقاعدة البيانات بعد.')).toBeVisible();
  });
});

test('link preview data is complete and absolute', async ({ page, request }) => {
  await page.goto('');
  const meta = (selector: string) => page.locator(`meta[${selector}]`).getAttribute('content');
  const image = (await meta('property="og:image"'))!;
  expect(image).toBe('http://localhost:4173/mca-wedding-invitation/og/og-image.jpg');
  expect(await meta('property="og:title"')).toBe('دعوة زفاف عبد الله كلكولي');
  expect(await meta('property="og:locale"')).toBe('ar_DZ');
  expect(await meta('name="twitter:card"')).toBe('summary_large_image');
  const picture = await request.get(image);
  expect(picture.headers()['content-type']).toBe('image/jpeg');
  expect((await picture.body()).length).toBeLessThan(300 * 1024);
  const manifest = new URL((await page.locator('link[rel="manifest"]').getAttribute('href'))!, page.url());
  const { icons } = (await (await request.get(manifest.href)).json()) as { icons: { src: string }[] };
  expect(icons.length).toBeGreaterThan(0);
  for (const icon of icons) expect((await request.get(new URL(icon.src, manifest).href)).status()).toBe(200);
});
