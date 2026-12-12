import {
  PRODUCT_SEARCH_MAX_LENGTH,
  SEARCH_FORBIDDEN_CHARACTERS,
} from '@shared/products';
import { hasNulCharacter } from '@shared/validation';

// Returns the message to show for an invalid search term, null when it is fine.
export function getSearchError(term: string): string | null {
  const trimmedTerm = term.trim();
  if (trimmedTerm.length > PRODUCT_SEARCH_MAX_LENGTH) {
    return `Search is too long (max ${PRODUCT_SEARCH_MAX_LENGTH} characters)`;
  }
  if (
    hasNulCharacter(trimmedTerm) ||
    SEARCH_FORBIDDEN_CHARACTERS.test(trimmedTerm)
  ) {
    return 'Search contains invalid characters';
  }
  return null;
}
