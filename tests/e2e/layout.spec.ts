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

/** Texts, buttons and fields that the two club lines would touch. Text is measured letter by letter, not by its box. */
async function underTheRails(page: Page) {
  return page.evaluate(() => {
    const rails = [...document.querySelectorAll('.rail')].map((rail) => rail.getBoundingClientRect());
    const [left, right] = [
      Math.max(...rails.map((r) => (r.right < 200 ? r.right : 0))),
      Math.min(...rails.map((r) => (r.left > 200 ? r.left : 1e6))),
    ];
    const touched: string[] = [];
    const check = (box: DOMRect, label: string) => {
      const onScreen = box.width && box.bottom > 0 && box.top < window.innerHeight;
      if (onScreen && (box.left < left - 0.5 || box.right > right + 0.5))
        touched.push(
          `${label.trim().slice(0, 30)}: ${box.left.toFixed(1)}..${box.right.toFixed(1)} of ${left}..${right}`,
        );
    };
    const skip = (element: Element | null) => !element || element.closest('.visually-hidden, .trap, noscript, [inert]');
    const texts = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let node = texts.nextNode(); node; node = texts.nextNode()) {
      if (!node.textContent?.trim() || skip(node.parentElement)) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const box of range.getClientRects()) check(box, node.textContent);
    }
    for (const control of document.querySelectorAll('a, button, input, textarea, iframe'))
      if (!skip(control) && !control.matches('.splash__button'))
        check(control.getBoundingClientRect(), control.outerHTML);
    return touched;
  });
}

const railBoxes = (page: Page, scope: string) =>
  page.locator(`${scope} .rail`).evaluateAll((rails) =>
    rails.map((rail) => {
      const { left, right, top, bottom } = rail.getBoundingClientRect();
      return { left, right, top, bottom, paint: getComputedStyle(rail).backgroundImage };
    }),
  );

test('the club lines run along the real left and right edges and cover nothing', async ({ page, db }) => {
  db.seed('approved', 4);
  const { width, height } = page.viewportSize()!;
  await page.goto('');
  await expect(page.locator('.splash .rail')).toHaveCount(2);
  const [wideGreen, wideRed] = await railBoxes(page, '.splash');
  expect(await underTheRails(page)).toEqual([]);

  await openInvitation(page);
  const visible = async () => {
    const [green, red] = await railBoxes(page, '.invite');
    expect(green).toMatchObject({ left: 0, top: 0, bottom: height });
    expect(red).toMatchObject({ right: width, top: 0, bottom: height });
    return [green!, red!] as const;
  };
  const [green, red] = await visible();
  expect(green.paint).toContain('rgb(1, 113, 74)'); // --mca-green on the left
  expect(red.paint).toContain('rgb(222, 26, 33)'); // --mca-red on the right
  const line = await page.evaluate(() => {
    const rail = document.querySelector('.invite .rail--green')!;
    return getComputedStyle(rail).backgroundSize;
  });
  expect(line).toContain(width < 1000 ? '5px' : '8px');
  for (const [wide, thin] of [
    [wideGreen!, green],
    [wideRed!, red],
  ] as const)
    expect(wide.right - wide.left).toBeGreaterThan((thin.right - thin.left) * 1.4); // bolder on the opening screen

  await scrollThrough(page, async () => {
    await visible();
    expect(await underTheRails(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
});

test('falling decoration stays behind the content and within its limits', async ({ page, db }) => {
  db.seed('approved', 4);
  const { width } = page.viewportSize()!;
  await openInvitation(page);
  const pieces = await page
    .locator('.invite .piece')
    .evaluateAll((all) => all.filter((piece) => getComputedStyle(piece).display !== 'none').length);
  expect(pieces).toBeGreaterThan(8);
  expect(pieces).toBeLessThanOrEqual(width < 1000 ? 14 : 24);
  for (const decoration of ['.falling', '.bunting', '.rails'])
    expect(await page.locator(`.invite ${decoration}`).evaluate((e) => getComputedStyle(e).pointerEvents)).toBe('none');
  const logo = page.locator('.piece--logo img');
  expect(await logo.evaluate((image: HTMLImageElement) => image.currentSrc)).toContain('/brand/mca-logo-');
  const size = await logo.evaluate((image: HTMLImageElement) => image.offsetWidth);
  expect(size).toBeGreaterThanOrEqual(18);
  expect(size).toBeLessThanOrEqual(26);

  // Made touchable and stretched over the whole screen, a piece must still lie below every text.
  await page.evaluate(() => {
    const sheet = new CSSStyleSheet(); // the page's security policy refuses <style> elements
    sheet.replaceSync(`.falling, .falling * { pointer-events: auto !important; }
      .falling .piece { inset: 0 !important; width: 100% !important; transform: none !important; opacity: 1 !important; }`);
    document.adoptedStyleSheets = [sheet];
  });
  await scrollThrough(page, async () => {
    const covered = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('main p, main h2, main h3, main a, main button, main time, .hero p')]
        .filter((element) => {
          if (element.closest('.visually-hidden')) return false;
          const box = element.getBoundingClientRect();
          const [x, y] = [box.left + box.width / 2, box.top + box.height / 2];
          if (!box.width || y < 0 || y >= window.innerHeight) return false;
          return Boolean(document.elementFromPoint(x, y)?.closest('.falling'));
        })
        .map((element) => element.textContent?.slice(0, 40)),
    );
    expect(covered).toEqual([]);
  });
});

test("the bride's line is as clear as the groom's name", async ({ page }) => {
  await openInvitation(page);
  await page.waitForTimeout(1700); // everything has arrived at its place
  const read = (selector: string) =>
    page.locator(selector).evaluate((element) => {
      const { fontSize, fontFamily } = getComputedStyle(element);
      const range = document.createRange();
      range.selectNodeContents(element);
      const lines = [...range.getClientRects()];
      return {
        size: parseFloat(fontSize),
        fontFamily,
        left: Math.min(...lines.map((line) => line.left)),
        right: Math.max(...lines.map((line) => line.right)),
        bottom: element.getBoundingClientRect().bottom,
        lines: Math.round(element.getBoundingClientRect().height / parseFloat(getComputedStyle(element).lineHeight)),
      };
    });
  const groom = await read('.hero__groom');
  const bride = await read('.hero__bride');
  expect(bride.fontFamily).toBe(groom.fontFamily);
  expect(bride.size / groom.size).toBeGreaterThanOrEqual(0.85);
  expect(bride.left).toBeGreaterThan(7);
  expect(bride.right).toBeLessThan(page.viewportSize()!.width - 7);
  expect(bride.lines).toBeLessThanOrEqual(2);
  expect((await page.locator('.hero .wax-seal').boundingBox())!.y).toBeGreaterThanOrEqual(bride.bottom - 1);
});

test('the whole verse wraps over several lines on a phone', async ({ page }) => {
  await openInvitation(page);
  const lines = await page.locator('.hero__verse p').evaluate((verse) => {
    const range = document.createRange();
    range.selectNodeContents(verse);
    return new Set([...range.getClientRects()].map(({ bottom }) => Math.round(bottom / 8))).size;
  });
  if (page.viewportSize()!.width < 500) expect(lines).toBeGreaterThanOrEqual(3);
  expect(await page.locator('.hero__verse p').evaluate((verse) => getComputedStyle(verse).fontFamily)).toMatch(/Amiri/);
});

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
  expect(items).toHaveLength(3);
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
  db.seed('rejected', 1);
  db.seed('approved', 2, 'رسالة طويلة نسبيًا لاختبار البطاقة على الشاشات الضيقة، مع دعاء جميل للعروسين بالسعادة.');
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
