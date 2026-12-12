import { afterEach, describe, expect, it, vi } from 'vitest';
import { getResetPageUrl } from './reset-page.js';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('getResetPageUrl', () => {
  it('should build the reset page address from APP_URL', () => {
    vi.stubEnv('APP_URL', 'https://careme.example.com');

    expect(getResetPageUrl()).toBe('https://careme.example.com/reset-password');
  });

  it('should throw when APP_URL is missing', () => {
    vi.stubEnv('APP_URL', '');

    expect(getResetPageUrl).toThrow('Missing APP_URL environment variable');
  });
});
