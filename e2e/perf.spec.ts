import { test, expect } from '@playwright/test';
import type { Browser } from '@playwright/test';
import { BYPASS_STATE_PATH } from './global-setup';

// Performance audit of a deployment (docs/features/performance-audit.md).
// `test` comes from @playwright/test, not from ./test: the audit needs the real
// backend, while ./test aborts every /api/* request. Only read-only requests
// are made: pages without a session and public or session-less GET endpoints.
test.skip(
  !process.env.E2E_BASE_URL || !process.env.PERF_AUDIT,
  'Needs E2E_BASE_URL and PERF_AUDIT=1: it measures a real deployment',
);
// One browser is enough to measure the server and the network.
test.skip(
  ({ browserName }) => browserName !== 'chromium',
  'The audit runs on Chromium only',
);

const SAMPLES = 10;

// Targets of the issue #93, in milliseconds.
const TARGET_MAIN_PAGE_MS = 1500;
const TARGET_OTHER_PAGE_MS = 1000;
const TARGET_API_READ_MS = 500;

const OTHER_PAGES = ['/login', '/signup', '/forgot-password'];
const PUBLIC_API_READS = ['/api/health', '/api/auth/me'];

function percentile(sortedValues: number[], fraction: number): number {
  const rank = Math.ceil(fraction * sortedValues.length);
  return sortedValues[Math.max(rank - 1, 0)];
}

// The Playwright `baseURL` fixture is optional in its type. The suite is
// skipped without E2E_BASE_URL, so a missing value here is a setup error.
function requireBaseURL(baseURL: string | undefined): string {
  if (!baseURL) {
    throw new Error('The performance audit needs a baseURL (E2E_BASE_URL).');
  }
  return baseURL;
}

// The first sample is reported apart: it is the closest to a cold start. The
// median and the p95 are computed on the other ones. With 9 of them the p95 is
// the slowest sample: it is a worst case, not a statistical percentile.
function report(label: string, targetMs: number, samples: number[]): number {
  const [cold, ...warm] = samples;
  const sorted = [...warm].sort((a, b) => a - b);
  const median = percentile(sorted, 0.5);
  const p95 = percentile(sorted, 0.95);
  const outcome = median <= targetMs ? 'met' : 'GAP';
  const line =
    `${label}: first ${cold} ms, median ${median} ms, p95 ${p95} ms ` +
    `(target ${targetMs} ms) -> ${outcome}`;
  console.log(line);
  test.info().annotations.push({ type: 'perf', description: line });
  return median;
}

async function collect(measureOnce: () => Promise<number>): Promise<number[]> {
  const samples: number[] = [];
  // Sequential on purpose: parallel requests would measure the queue.
  for (let i = 0; i < SAMPLES; i += 1) {
    samples.push(Math.round(await measureOnce()));
  }
  return samples;
}

// A new context for each sample, so that the browser cache never helps. Time is
// taken when the first heading is visible: the page is a SPA, so the `load`
// event comes before the content.
async function measurePageOnce(
  browser: Browser,
  baseURL: string,
  path: string,
): Promise<number> {
  const context = await browser.newContext({
    baseURL,
    storageState: BYPASS_STATE_PATH,
  });
  try {
    const page = await context.newPage();
    await page.goto(path);
    await page.getByRole('heading').first().waitFor();
    return await page.evaluate(() => performance.now());
  } finally {
    await context.close();
  }
}

test('@perf main page loads within its target', async ({
  browser,
  baseURL,
}) => {
  // Without a session "/" redirects to the login: that is the first load of an
  // anonymous visitor. The list of products needs a session and is not measured.
  const samples = await collect(() =>
    measurePageOnce(browser, requireBaseURL(baseURL), '/'),
  );

  expect
    .soft(report('GET /', TARGET_MAIN_PAGE_MS, samples))
    .toBeLessThanOrEqual(TARGET_MAIN_PAGE_MS);
});

for (const path of OTHER_PAGES) {
  test(`@perf ${path} loads within its target`, async ({
    browser,
    baseURL,
  }) => {
    const samples = await collect(() =>
      measurePageOnce(browser, requireBaseURL(baseURL), path),
    );

    expect
      .soft(report(`GET ${path}`, TARGET_OTHER_PAGE_MS, samples))
      .toBeLessThanOrEqual(TARGET_OTHER_PAGE_MS);
  });
}

for (const path of PUBLIC_API_READS) {
  test(`@perf GET ${path} answers within its target`, async ({ request }) => {
    const samples = await collect(async () => {
      const start = performance.now();
      await request.get(path);
      return performance.now() - start;
    });

    expect
      .soft(report(`GET ${path}`, TARGET_API_READ_MS, samples))
      .toBeLessThanOrEqual(TARGET_API_READ_MS);
  });
}
