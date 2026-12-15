import { appendFileSync, mkdirSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, test } from './helpers';

const record = (line: string) => {
  mkdirSync('test-results', { recursive: true });
  appendFileSync('test-results/performance.txt', `${line}\n`);
  console.log(line);
};

test.describe.configure({ mode: 'serial' });

/** Frame times of one opening, from the tap until the last particle is gone. */
async function measureBurst(page: Page, slowdown: number) {
  await page.goto('');
  await page.waitForTimeout(1500); // sprites are prepared while the visitor reads
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
  const frames = await page.evaluate(async () => {
    const times: number[] = [];
    let last = performance.now();
    const tick = (now: number) => {
      times.push(now - last);
      last = now;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    document.querySelector<HTMLButtonElement>('.splash__button')!.click();
    do await new Promise((resolve) => setTimeout(resolve, 50));
    while (document.querySelector('canvas'));
    return times.sort((a, b) => a - b);
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await cdp.detach();
  return {
    average: frames.reduce((a, b) => a + b, 0) / frames.length,
    median: frames[Math.floor(frames.length / 2)]!,
    p95: frames[Math.floor(frames.length * 0.95)]!,
  };
}

for (const slowdown of [1, 4]) {
  test(`burst frame time, CPU slowed x${slowdown}`, async ({ page }) => {
    const runs = [];
    for (let i = 0; i < 3; i++) runs.push(await measureBurst(page, slowdown));
    const { average, median, p95 } = runs.sort((a, b) => a.average - b.average)[1]!;
    const fps = (1000 / average).toFixed(0);
    record(
      `burst cpu-x${slowdown}: average ${average.toFixed(1)} ms (${fps} fps), median ${median.toFixed(1)} ms, p95 ${p95.toFixed(1)} ms`,
    );
    expect(average).toBeLessThan(slowdown === 1 ? 20 : 34);
  });
}

test('loads fast on a simulated 4G phone, without layout shift', async ({ page, expectedErrors }) => {
  // Intercepted requests are slower than real ones: let the browser load the files by itself.
  await page.unrouteAll();
  expectedErrors.push(/Failed to load|ERR_|Content Security|frame/i);
  await page.setContent('<h1>دعوة</h1>'); // starts the browser's graphics process before the measurement
  await page.waitForTimeout(800);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 150,
    downloadThroughput: (1.6 * 1024 * 1024) / 8,
    uploadThroughput: (750 * 1024) / 8,
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.addInitScript(() => {
    const vitals = { lcp: 0, cls: 0, shifts: [] as string[] };
    (window as unknown as { vitals: typeof vitals }).vitals = vitals;
    const watch = (type: string, read: (entry: PerformanceEntry) => void) =>
      new PerformanceObserver((list) => list.getEntries().forEach(read)).observe({ type, buffered: true });
    watch('largest-contentful-paint', (entry) => (vitals.lcp = entry.startTime));
    watch('layout-shift', (entry) => {
      const shift = entry as PerformanceEntry & {
        value: number;
        hadRecentInput: boolean;
        sources: { node: Node | null }[];
      };
      if (shift.hadRecentInput) return;
      vitals.cls += shift.value;
      vitals.shifts.push(
        `${shift.value.toFixed(4)} ${shift.sources.map(({ node }) => (node as Element | null)?.className).join(' ')}`,
      );
    });
  });
  await page.goto('');
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(500);
  const vitals = () =>
    page.evaluate(() => (window as unknown as { vitals: { lcp: number; cls: number; shifts: string[] } }).vitals);
  await expect.poll(async () => (await vitals()).lcp).toBeGreaterThan(0);
  await page.waitForTimeout(800);
  const { lcp } = await vitals();
  await page.getByRole('button', { name: 'افتح الدعوة' }).click();
  await expect(page.locator('canvas')).toHaveCount(1);
  await expect(page.locator('canvas')).toHaveCount(0, { timeout: 15_000 });
  for (let y = 0; y < 5000; y += 400) {
    await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), y);
    await page.waitForTimeout(120);
  }
  const { cls, shifts } = await vitals();
  record(`load on 4G, cpu-x4: LCP ${(lcp / 1000).toFixed(2)} s, CLS ${cls.toFixed(4)} (${shifts.join('; ')})`);
  expect(lcp).toBeLessThan(2500);
  expect(cls, shifts.join('\n')).toBeLessThan(0.05);
});
