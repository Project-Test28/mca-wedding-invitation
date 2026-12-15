import { expect, test } from './helpers';

const openButton = { name: 'افتح الدعوة' };

test('is the first thing visitors see, with the real logo', async ({ page, isMobile }) => {
  await page.goto('');
  await expect(page.getByTestId('splash')).toBeVisible();
  await expect(page.getByText('أهلًا وسهلًا بكم في فرحتنا')).toBeVisible();
  await expect(page.getByText(isMobile ? 'المس الشعار لفتح الدعوة' : 'انقر على الشعار لفتح الدعوة')).toBeVisible();
  const logo = page.locator('.splash__logo');
  await expect
    .poll(() => logo.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0))
    .toBe(true);
  expect(await logo.evaluate((image: HTMLImageElement) => image.currentSrc)).toContain('/brand/mca-logo-');
  expect(await page.locator('.invite').evaluate((element: HTMLElement) => element.inert)).toBe(true);
  if (!isMobile) await page.mouse.wheel(0, 900);
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test('tap breaks the logo, opens the invitation and cleans up', async ({ page, browserName, isMobile }) => {
  // The limit is three seconds. Desktop WebKit draws without a GPU here, beside three other browsers: 1.7 s alone.
  const limit = browserName === 'webkit' && !isMobile ? 6000 : 3000;
  await page.goto('');
  const button = page.getByRole('button', openButton);
  await expect(button).toBeVisible();
  await button.click();
  const started = Date.now();
  await expect(page.locator('canvas.burst-canvas')).toHaveCount(1);
  await expect(page.getByTestId('splash')).toHaveCount(0, { timeout: limit });
  expect(Date.now() - started).toBeLessThan(limit);
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.locator('h1')).toBeFocused();
  const invite = page.locator('.invite');
  await expect
    .poll(() => invite.evaluate((element: HTMLElement) => [element.style.clipPath, element.inert]))
    .toEqual(['', false]);
  await expect(page.locator('canvas')).toHaveCount(0, { timeout: 6000 });
  await page.evaluate(() => window.scrollTo({ top: 500, behavior: 'instant' }));
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
});

test('draws many coloured particles in mid-flight', async ({ page }) => {
  await page.goto('');
  await page.getByRole('button', openButton).click();
  const paint = () =>
    page.evaluate(() => {
      const seen = { red: 0, gold: 0, green: 0 };
      const canvas = document.querySelector<HTMLCanvasElement>('canvas.burst-canvas');
      if (!canvas) return seen;
      const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3]! < 200) continue;
        const [r, g, b] = [data[i]!, data[i + 1]!, data[i + 2]!];
        if (r > 150 && g < 80 && b < 90) seen.red++;
        else if (r > 170 && g > 130 && b < 150) seen.gold++;
        else if (g > 80 && r < 60) seen.green++;
      }
      return seen;
    });
  const most = { red: 0, gold: 0, green: 0 };
  for (let i = 0; i < 12; i++) {
    const now = await paint();
    for (const colour of ['red', 'gold', 'green'] as const) most[colour] = Math.max(most[colour], now[colour]);
    await page.waitForTimeout(60);
  }
  expect(most.red).toBeGreaterThan(400);
  expect(most.gold).toBeGreaterThan(400);
  expect(most.green).toBeGreaterThan(150);
});

for (const key of ['Enter', 'Space']) {
  test(`opens with the ${key} key`, async ({ page }) => {
    await page.goto('');
    const button = page.getByRole('button', openButton);
    await button.focus();
    await expect(button).toBeFocused();
    await page.keyboard.press(key);
    await expect(page.locator('h1')).toBeFocused({ timeout: 5000 });
  });
}

test('a second tap changes nothing', async ({ page }) => {
  await page.goto('');
  await page.getByRole('button', openButton).dblclick();
  await expect(page.locator('canvas')).toHaveCount(1);
  await expect(page.locator('h1')).toBeFocused({ timeout: 5000 });
});

test('respects reduced motion: no burst, a short fade', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('');
  await page.getByRole('button', openButton).click();
  await expect(page.locator('canvas')).toHaveCount(0);
  await expect(page.getByTestId('splash')).toHaveCount(0, { timeout: 2000 });
  await expect(page.locator('h1')).toBeFocused();
});
