import type { Page } from '@playwright/test';

// The three forms that carry the Turnstile captcha (issue #303), shared by the
// specs that need the widget to have finished: the submit button is enabled
// only once it has given a token.
const PASSWORD = 'Str0ng!pass';

export interface CaptchaForm {
  name: string;
  path: string;
  api: string;
  submit: string;
  fill: (page: Page) => Promise<void>;
}

export const captchaForms: CaptchaForm[] = [
  {
    name: 'login',
    path: '/login',
    api: '/api/auth/login',
    submit: 'Sign in',
    fill: async (page) => {
      await page.getByLabel('Email*').fill('jane@example.com');
      await page.getByLabel('Password*').fill('any-password');
    },
  },
  {
    name: 'signup',
    path: '/signup',
    api: '/api/auth/signup',
    submit: 'Create account',
    fill: async (page) => {
      await page.getByLabel('First Name*').fill('Jane');
      await page.getByLabel('Last Name*').fill('Doe');
      await page.getByLabel('Email*').fill('jane@example.com');
      await page.getByLabel('Password*', { exact: true }).fill(PASSWORD);
      await page.getByLabel('Confirm Password*').fill(PASSWORD);
      await page
        .getByRole('checkbox', { name: /read the privacy policy/i })
        .check();
    },
  },
  {
    name: 'recover',
    path: '/forgot-password',
    api: '/api/auth/recover',
    submit: 'Send reset link',
    fill: async (page) => {
      await page.getByLabel('Email*').fill('jane@example.com');
    },
  },
];
