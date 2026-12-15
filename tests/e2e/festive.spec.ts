import type { Page } from '@playwright/test';
import { expect, openInvitation, test } from './helpers';

/** The state of every running or paused animation of the flags and the falling pieces. */
const states = (page: Page) =>
  page.evaluate(() =>
    document
      .getAnimations()
      .filter(({ effect }) => (effect as KeyframeEffect).target?.matches('.invite :is(.piece, .flag)'))
      .map(({ playState }) => playState),
  );
const places = (page: Page) =>
  page.locator('.invite .piece').evaluateAll((pieces) => pieces.map((piece) => getComputedStyle(piece).transform));

test('flags sway and pieces fall once the invitation is open', async ({ page }) => {
  await page.goto('');
  await expect(page.locator('.splash .piece')).toHaveCount(6); // very few, so the logo keeps the attention
  await page.getByRole('button', { name: 'افتح الدعوة' }).click();
  await expect(page.locator('.splash')).toHaveCount(0, { timeout: 8000 });
  await expect(page.locator('.bunting')).toBeInViewport();
  for (const colour of ['green', 'red', 'gold'])
    expect(await page.locator(`.flag--${colour}`).count()).toBeGreaterThan(1);
  await expect(page.locator('canvas')).toHaveCount(0, { timeout: 8000 }); // the pieces wait for the last heart of the burst
  await expect(page.locator('.invite .piece')).toHaveCount(24);
  for (const kind of ['heart', 'paper', 'ribbon', 'spark', 'logo'])
    expect(await page.locator(`.invite .piece--${kind}`).count()).toBeGreaterThan(0);
  await expect.poll(async () => new Set(await states(page))).toEqual(new Set(['running']));
  const before = await places(page);
  await expect.poll(() => places(page)).not.toEqual(before);
});

test('everything pauses while the tab is hidden', async ({ page }) => {
  await openInvitation(page);
  const turn = (hidden: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(document, 'hidden', { configurable: true, value });
      document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);
  await expect.poll(async () => new Set(await states(page))).toEqual(new Set(['running']));
  await turn(true);
  await expect.poll(async () => new Set(await states(page))).toEqual(new Set(['paused']));
  await turn(false);
  await expect.poll(async () => new Set(await states(page))).toEqual(new Set(['running']));
});

test('reduced motion: the decoration is there, and nothing moves', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openInvitation(page);
  await expect(page.locator('.bunting')).toBeInViewport();
  const shown = () =>
    page.locator('.invite :is(.piece, .flag)').evaluateAll((all) =>
      all
        .filter((element) => getComputedStyle(element).display !== 'none')
        .map((element) => {
          const { x, y } = element.getBoundingClientRect();
          return [Math.round(x), Math.round(y), Number(getComputedStyle(element).opacity) > 0];
        }),
    );
  const before = await shown();
  expect(before.length).toBeGreaterThan(15);
  expect(before.every(([, , seen]) => seen)).toBe(true);
  expect(await states(page)).toEqual([]);
  await page.waitForTimeout(700);
  expect(await shown()).toEqual(before);
});
