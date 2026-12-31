import type { Page } from '@playwright/test';
import { test, expect } from './test';
import { mockNoSession } from './helpers';

// The photo panel must not make the page taller than the viewport: with the
// portrait photo at its natural height, the desktop auth pages used to scroll.
for (const path of ['/login', '/signup']) {
  test(`${path} does not scroll on a desktop viewport`, async ({ page }) => {
    await page.setViewportSize({ width: 1826, height: 867 });
    await mockNoSession(page);
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.locator('aside img').evaluate(async (img) => {
      if (img instanceof HTMLImageElement) await img.decode();
    });

    const { scrollHeight, innerHeight } = await page.evaluate(() => ({
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
    }));
    expect(scrollHeight).toBeLessThanOrEqual(innerHeight);
  });
}

// On mobile the signup card is at least 80vh tall and at most 85vh: it grows
// with its content between the two. The desktop layout has no such limits.
test.describe('signup card height', () => {
  async function cardLimits(
    page: Page,
    viewport: { width: number; height: number },
  ) {
    await page.setViewportSize(viewport);
    await mockNoSession(page);
    await page.goto('/signup');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    return page
      .locator('main > div')
      .first()
      .evaluate((card) => {
        const { minHeight, maxHeight } = getComputedStyle(card);
        return { minHeight, maxHeight };
      });
  }

  test('is limited between 80vh and 85vh on mobile', async ({ page }) => {
    const height = 844;
    const limits = await cardLimits(page, { width: 390, height });

    // WebKit reports the computed lengths with float noise (717.400024px).
    expect(Number.parseFloat(limits.minHeight)).toBeCloseTo(height * 0.8, 1);
    expect(Number.parseFloat(limits.maxHeight)).toBeCloseTo(height * 0.85, 1);
  });

  test('has no such limits on a desktop viewport', async ({ page }) => {
    const limits = await cardLimits(page, { width: 1826, height: 867 });

    expect(limits).toEqual({ minHeight: 'auto', maxHeight: 'none' });
  });
});
