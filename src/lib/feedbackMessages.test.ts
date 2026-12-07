import { describe, expect, it } from 'vitest';
import { COMMON_AUTH_ERROR_DESCRIPTIONS } from '@/lib/auth/authErrors';
import {
  RATE_LIMITED_FEEDBACK,
  RATE_LIMITED_MESSAGE,
  SERVER_ERROR_TITLE,
} from './feedbackMessages';

describe('feedbackMessages', () => {
  it('keeps the shared server error title', () => {
    expect(SERVER_ERROR_TITLE).toBe('Server Error');
  });

  it('keeps the rate limit title and description', () => {
    expect(RATE_LIMITED_FEEDBACK).toEqual({
      title: 'Too many attempts',
      description: 'Please wait a moment and try again.',
    });
  });

  it('keeps the rate limit as one sentence for the forms that show text only', () => {
    expect(RATE_LIMITED_MESSAGE).toBe(
      'Too many attempts. Please wait a moment and try again.',
    );
  });

  it('uses the same rate limit sentence in the auth messages', () => {
    expect(COMMON_AUTH_ERROR_DESCRIPTIONS['rate-limited']).toBe(
      RATE_LIMITED_MESSAGE,
    );
  });
});
