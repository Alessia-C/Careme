import { describe, expect, it } from 'vitest';
import { parseRecoveryFragment } from './resetFragment';

describe('parseRecoveryFragment', () => {
  it('reads both tokens from the fragment Supabase sends', () => {
    expect(
      parseRecoveryFragment(
        '#access_token=abc.def&refresh_token=v1.xyz&type=recovery',
      ),
    ).toEqual({ accessToken: 'abc.def', refreshToken: 'v1.xyz' });
  });

  it('accepts a fragment without the leading #', () => {
    expect(parseRecoveryFragment('access_token=abc&refresh_token=xyz')).toEqual(
      { accessToken: 'abc', refreshToken: 'xyz' },
    );
  });

  it('returns null for an empty fragment', () => {
    expect(parseRecoveryFragment('')).toBeNull();
  });

  it('returns null when a token is missing', () => {
    expect(parseRecoveryFragment('#access_token=abc')).toBeNull();
    expect(parseRecoveryFragment('#refresh_token=xyz')).toBeNull();
  });

  it('returns null for the error Supabase sends on an expired link', () => {
    expect(
      parseRecoveryFragment(
        '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid',
      ),
    ).toBeNull();
  });

  it('returns null when the tokens are blank', () => {
    expect(
      parseRecoveryFragment('#access_token=%20%20&refresh_token=xyz'),
    ).toBeNull();
  });
});
