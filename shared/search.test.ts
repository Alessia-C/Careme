import { describe, expect, it } from 'vitest';
import { SEARCH_FORBIDDEN_CHARACTERS, getSearchError } from './search';

describe('getSearchError', () => {
  it.each(['', 'serum', 'Eye Palette', '  mac  ', 'Crème'])(
    'accepts "%s"',
    (term) => {
      expect(getSearchError(term)).toBeNull();
    },
  );

  it.each(['50%', 'a_b', 'a\\b', 'a*b', 'a"b', 'a,b', 'Serum (30ml)', 'a)b'])(
    'rejects "%s" for its forbidden character',
    (term) => {
      expect(getSearchError(term)).toBe('Search contains invalid characters');
    },
  );

  it('rejects a NUL character', () => {
    expect(getSearchError('a\u0000b')).toBe(
      'Search contains invalid characters',
    );
  });

  it('accepts 100 characters and rejects 101', () => {
    expect(getSearchError('a'.repeat(100))).toBeNull();
    expect(getSearchError('a'.repeat(101))).toBe(
      'Search is too long (max 100 characters)',
    );
  });

  it('measures the length after trimming, like the API', () => {
    expect(getSearchError(`  ${'a'.repeat(100)}  `)).toBeNull();
  });
});

describe('SEARCH_FORBIDDEN_CHARACTERS', () => {
  // Wildcards of LIKE, syntax of the PostgREST filter, and the quote and the
  // backslash that would let a search term leave its quoted value.
  it.each(['%', '_', '\\', '*', '"', ',', '(', ')'])(
    'should match %s',
    (character) => {
      expect(SEARCH_FORBIDDEN_CHARACTERS.test(`cream ${character} 30`)).toBe(
        true,
      );
    },
  );

  it.each([
    ['letters and spaces', 'Smart Fusion'],
    ['digits', 'n34'],
    ['accented letters', 'Crème'],
    ['an apostrophe, a dot and a dash', "L'Oréal Paris v.2 - 30ml"],
    ['an email', 'anna.rossi+test@email.com'],
  ])('should not match %s', (_reason, term) => {
    expect(SEARCH_FORBIDDEN_CHARACTERS.test(term)).toBe(false);
  });
});
