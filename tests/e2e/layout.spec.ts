import type { Page } from '@playwright/test';
import { expect, NO_SUPABASE, openInvitation, scrollThrough, signIn, test } from './helpers';

/** Horizontal scrolling, text outside the screen, and text cut by its own box. */
async function layoutProblems(page: Page) {
  return page.evaluate(() => {
    const problems: string[] = [];
    const width = window.innerWidth;
    const pageWidth = document.documentElement.scrollWidth;
    if (pageWidth > width) problems.push(`page is ${pageWidth}px wide on a ${width}px screen`);
    for (const element of document.querySelectorAll<HTMLElement>('body *')) {
      const ownText = [...element.childNodes].some((node) => node.nodeType === 3 && node.textContent?.trim());
      if (!ownText || element.closest('.visually-hidden, .trap, noscript, [inert]')) continue;
      const box = element.getBoundingClientRect();
      if (!box.width) continue;
      const label = `"${element.textContent?.trim().slice(0, 30)}"`;
      if (box.left < -0.5 || box.right > width + 0.5)
        problems.push(`${label} leaves the screen: ${box.left}..${box.right}`);
      const style = getComputedStyle(element);
      if (style.overflowX !== 'visible' && element.scrollWidth > element.clientWidth + 1)
        problems.push(`${label} is cut`);
      if (style.letterSpacing !== 'normal' && style.letterSpacing !== '0px')
        problems.push(`${label} has letter-spacing`);
      if (/\p{Extended_Pictographic}/u.test(element.textContent ?? '')) problems.push(`${label} contains an emoji`);
    }
    return [...new Set(problems)];
  });
}

async function smallTargets(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>('a, button, input, textarea')]
      .filter((element) => !element.closest('.trap, [inert]') && element.getBoundingClientRect().width > 0)
      .map((element) => ({
        name: element.getAttribute('aria-label') ?? element.textContent ?? '',
        box: element.getBoundingClientRect(),
      }))
      .filter(({ box }) => box.width < 47.5 || box.height < 47.5)
      .map(({ name, box }) => `${name.trim()} ${box.width.toFixed(0)}x${box.height.toFixed(0)}`),
  );
}

test('opening screen fits the screen', async ({ page }) => {
  await page.goto('');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  expect(await layoutProblems(page)).toEqual([]);
  const { width, height } = page.viewportSize()!;
  const logo = (await page.locator('.splash__logo').boundingBox())!;
  expect(Math.abs(logo.x + logo.width / 2 - width / 2)).toBeLessThan(2);
  for (const text of await page.locator('.splash p').all()) {
    const box = (await text.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
  }
});

test('invitation never overflows, cuts or overlaps', async ({ page, db }) => {
  db.seed('approved', 3, 'ألف مبروك للعروسين، أسأل الله أن يجمع بينكما في خير وأن يبارك لكما.\nدامت أفراحكم.');
  db.entries[0]!.name = 'الاسمالطويلجدابدونمسافاتلاختبارالالتفافداخلالبطاقةالصغيرة';
  await openInvitation(page);
  await scrollThrough(page, async () => expect(await layoutProblems(page)).toEqual([]));
  await page.locator('#guestbook').scrollIntoViewIfNeeded(); // messages load when the guest gets near them
  await expect(page.locator('.entry__name').first()).toBeVisible();
  await page.waitForTimeout(1000);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await smallTargets(page)).toEqual([]);

  // Each section starts where the previous one ends.
  const sections = await page.locator('main > *, .footer').evaluateAll((all) =>
    all.map((element) => {
      const { top, bottom } = element.getBoundingClientRect();
      return { top, bottom };
    }),
  );
  for (let i = 1; i < sections.length; i++) {
    expect(Math.abs(sections[i]!.top - sections[i - 1]!.bottom)).toBeLessThan(1);
  }
});

test('the guestbook keeps its height while it loads, so nothing below it jumps', async ({ page, db }) => {
  db.hold(); // the answer is on its way
  await openInvitation(page);
  const top = () =>
    page.locator('#share').evaluate((element) => Math.round(element.getBoundingClientRect().top + window.scrollY));
  const waiting = await top();
  await page.locator('#guestbook').scrollIntoViewIfNeeded();
  await expect(page.locator('.entry--ghost').first()).toBeVisible();
  const loading = await top();
  db.release();
  await expect(page.locator('.notice--empty')).toBeVisible();
  expect([loading, await top()]).toEqual([waiting, waiting]);
});

test('first screen shows both names and the date above the bottom bar', async ({ page }) => {
  await openInvitation(page);
  await page.waitForTimeout(1700);
  const bar = page.locator('.bottom-bar');
  const limit = (await bar.isVisible()) ? (await bar.boundingBox())!.y : page.viewportSize()!.height;
  for (const selector of ['.hero__groom', '.hero__bride', '.hero__date']) {
    const box = (await page.locator(selector).boundingBox())!;
    expect(box.y, selector).toBeGreaterThan(0);
    expect(box.y + box.height, selector).toBeLessThanOrEqual(limit);
  }
});

test('programme alternates sides without touching', async ({ page }) => {
  await openInvitation(page);
  await scrollThrough(page);
  await page.waitForTimeout(1000);
  const items = await page.locator('.timeline__item').evaluateAll((all) =>
    all.map((item) => {
      const rect = (selector: string) => {
        const { left, right, top, bottom } = item.querySelector(selector)!.getBoundingClientRect();
        return { left, right, top, bottom };
      };
      return { card: rect('.timeline__card'), node: rect('.timeline__node') };
    }),
  );
  expect(items).toHaveLength(4);
  const centre = page.viewportSize()!.width / 2;
  items.forEach(({ card, node }, index) => {
    if (index % 2 === 0) expect(card.left, `card ${index + 1} on the right`).toBeGreaterThan(centre);
    else expect(card.right, `card ${index + 1} on the left`).toBeLessThan(centre);
    expect(Math.abs((node.left + node.right) / 2 - centre)).toBeLessThan(1.5);
  });
  const boxes = items.flatMap(({ card, node }) => [card, node]);
  boxes.forEach((a, i) =>
    boxes.slice(i + 1).forEach((b) => {
      const apart = a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
      expect(apart, JSON.stringify([a, b])).toBe(true);
    }),
  );
});

test('admin, password, unavailable and 404 screens fit', async ({ page, db, expectedErrors }) => {
  expectedErrors.push(/404/);
  db.seed('pending', 2, 'رسالة طويلة نسبيًا لاختبار البطاقة على الشاشات الضيقة، مع دعاء جميل للعروسين بالسعادة.');
  await page.goto('admin');
  await expect(page.getByRole('button', { name: 'دخول' })).toBeVisible();
  expect(await layoutProblems(page)).toEqual([]);
  expect(await smallTargets(page)).toEqual([]);
  await signIn(page);
  await expect(page.locator('.review__card')).toHaveCount(2);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await smallTargets(page)).toEqual([]);
  await page.getByRole('button', { name: 'تغيير كلمة المرور' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.waitForTimeout(400);
  expect(await layoutProblems(page)).toEqual([]);
  expect(await smallTargets(page)).toEqual([]);
  for (const address of ['nope', `${NO_SUPABASE}?intro=0`, `${NO_SUPABASE}admin/`]) {
    await page.goto(address);
    expect(await layoutProblems(page)).toEqual([]);
  }
});
