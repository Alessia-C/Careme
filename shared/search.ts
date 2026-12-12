import { hasNulCharacter } from './validation.js';

// Search term of the lists (products, users): the same rules on both sides.
export const SEARCH_MAX_LENGTH = 100;

// Characters that are wildcards in LIKE (% _ \), in the PostgREST filter
// syntax (* , ( ) ") or that would close the quoted value. They are rejected
// instead of escaped: a search never needs them.
// This is a security barrier, not only a functional choice: search is pasted
// into the .or() filter of GET /api/products, so allowing " or , would let a
// caller add conditions to it. Do not remove a character without changing how
// the filter is built. The API decides; the client uses it only to save the
// user a round trip and a misleading generic error.
// Never add the g (or y) flag: .test() would remember lastIndex between calls
// and, with one regex shared by many modules, skip characters at random.
export const SEARCH_FORBIDDEN_CHARACTERS = /[%_\\*",()]/;

// Returns the message for an invalid search term, null when it is fine. The
// length is measured after trimming, like the API does.
export function getSearchError(term: string): string | null {
  const trimmedTerm = term.trim();
  if (trimmedTerm.length > SEARCH_MAX_LENGTH) {
    return `Search is too long (max ${SEARCH_MAX_LENGTH} characters)`;
  }
  if (
    hasNulCharacter(trimmedTerm) ||
    SEARCH_FORBIDDEN_CHARACTERS.test(trimmedTerm)
  ) {
    return 'Search contains invalid characters';
  }
  return null;
}
