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
