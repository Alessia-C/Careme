import {
  CAPTCHA_FAILED_MESSAGE,
  CAPTCHA_UNAVAILABLE_MESSAGE,
} from '../shared/captcha';
import { captchaForms } from './captcha-forms';
import { expectNoSeriousViolations, mockNoSession } from './helpers';
import { test, expect } from './test';

// The widget is the real one, with the public Turnstile test site key (see
// playwright.config.ts): it hands out a token without a challenge. Only the API
// is mocked. These tests need the network to reach challenges.cloudflare.com.

for (const form of captchaForms) {
  test.describe(`captcha on ${form.name}`, () => {
    test.beforeEach(async ({ page }) => {
      await mockNoSession(page);
    });

    test('enables the button once the widget gives a token and sends it', async ({
      page,
    }) => {
      const bodies: unknown[] = [];
      await page.route(`**${form.api}`, (route) => {
        bodies.push(route.request().postDataJSON());
        return route.fulfill({
          status: 400,
          json: { message: CAPTCHA_FAILED_MESSAGE },
        });
      });

      await page.goto(form.path);
      await form.fill(page);
      const submit = page.getByRole('button', { name: form.submit });
      await expect(submit).toBeEnabled();
      await submit.click();

      await expect(page.getByRole('alert')).toContainText(
        'The security check did not pass',
      );
      expect(bodies).toEqual([
        expect.objectContaining({ captchaToken: expect.any(String) }),
      ]);
      expect((bodies[0] as { captchaToken: string }).captchaToken).not.toBe('');
    });

    test('can be sent again after a failed submit', async ({ page }) => {
      const tokens: string[] = [];
      await page.route(`**${form.api}`, (route) => {
        tokens.push(route.request().postDataJSON().captchaToken);
        return route.fulfill({
          status: 400,
          json: { message: CAPTCHA_FAILED_MESSAGE },
        });
      });

      await page.goto(form.path);
      await form.fill(page);
      const submit = page.getByRole('button', { name: form.submit });
      await expect(submit).toBeEnabled();
      await submit.click();
      await expect(page.getByRole('alert')).toBeVisible();
      await expect(submit).toBeEnabled();
      await submit.click();

      await expect.poll(() => tokens.length).toBe(2);
      // The test site key always gives the same dummy token, so the tokens
      // cannot be compared: the unit tests check that the widget is reset.
      expect(tokens.every((token) => token !== '')).toBe(true);
    });

    test('keeps the form, not the outage page, when the security check is unavailable', async ({
      page,
    }) => {
      await page.route(`**${form.api}`, (route) =>
        route.fulfill({
          status: 503,
          json: { message: CAPTCHA_UNAVAILABLE_MESSAGE },
        }),
      );

      await page.goto(form.path);
      await form.fill(page);
      await page.getByRole('button', { name: form.submit }).click();

      await expect(page.getByRole('alert')).toContainText(
        'We couldn’t run the security check',
      );
      await expect(page.getByLabel('Email*')).toBeVisible();
    });

    test('has no serious accessibility violation with the widget loaded', async ({
      page,
    }) => {
      await page.goto(form.path);
      await form.fill(page);
      await expect(
        page.getByRole('button', { name: form.submit }),
      ).toBeEnabled();

      await expectNoSeriousViolations(page);
    });
  });
}
