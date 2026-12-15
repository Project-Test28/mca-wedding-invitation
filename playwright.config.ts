import { defineConfig, devices, type Project } from '@playwright/test';

const HEIGHTS: Record<number, number> = { 360: 740, 375: 667, 390: 844, 430: 932, 768: 1024, 1024: 768, 1440: 900 };
const EVERYTHING = new Set([390, 1440]);

/** Layout is checked at every width; behaviour at one phone and one desktop size, on both engines. */
const chromium = Object.entries(HEIGHTS).map(([w, height]): Project => {
  const width = Number(w);
  const mobile = width < 1000;
  return {
    name: `chromium-${width}`,
    testMatch: EVERYTHING.has(width) ? /.*\.spec\.ts/ : /layout\.spec\.ts/,
    testIgnore: /performance\.spec\.ts/,
    use: {
      browserName: 'chromium',
      viewport: { width, height },
      isMobile: mobile,
      hasTouch: mobile,
      deviceScaleFactor: mobile ? 2 : 1,
    },
  };
});

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  workers: process.env.CI ? 2 : 4,
  reporter: [['list'], ['json', { outputFile: 'test-results/e2e.json' }]],
  timeout: 45_000,
  expect: { timeout: 8_000 },
  use: {
    baseURL: 'http://localhost:4173/mca-wedding-invitation/',
    locale: 'ar',
    timezoneId: 'Africa/Algiers',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'node scripts/e2e-server.mjs',
    url: 'http://localhost:4173/mca-wedding-invitation/',
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [
    ...chromium,
    {
      // WebKit on Windows and Linux paints without a GPU, so it runs at density 1; layout is the same.
      name: 'webkit-390',
      testIgnore: /performance\.spec\.ts/,
      use: { ...devices['iPhone 14'], viewport: { width: 390, height: 664 }, deviceScaleFactor: 1, trace: 'off' },
    },
    {
      // Density 1 for the same reason. This large page is still slow work without a GPU, so it waits for the others.
      name: 'webkit-1440',
      testIgnore: /performance\.spec\.ts/,
      workers: 2,
      dependencies: [...chromium.map(({ name }) => name as string), 'webkit-390'],
      use: { ...devices['Desktop Safari'], viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, trace: 'off' },
    },
    {
      // Measured last and alone: other browsers running at the same time would distort the numbers.
      name: 'performance',
      testMatch: /performance\.spec\.ts/,
      dependencies: process.env.PERF_ONLY ? [] : ['webkit-1440'],
      use: {
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 2,
        trace: 'off',
        // Phones draw with a GPU; the default headless browser does not.
        channel: 'chromium',
        launchOptions: {
          args: [
            '--enable-gpu',
            '--ignore-gpu-blocklist',
            ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []),
          ],
        },
      },
    },
  ],
});
