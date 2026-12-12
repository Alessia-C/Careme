import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type SubmitEvent,
} from 'react';
import SearchInput from '@/components/SearchInput/SearchInput';
import { getSearchError } from '@shared/search';
import styles from './SearchField.module.css';

// The pause after the last key before the list is searched: a request per key
// would be wasted on a term that is still being typed.
export const SEARCH_DEBOUNCE_MS = 400;

interface SearchFieldProps {
  // Accessible name of the field (it has no visible label).
  label: string;
  placeholder: string;
  // Called with the trimmed term when the user presses Enter or stops typing,
  // and with an empty string when the field is cleared.
  onSearch: (term: string) => void;
}

const SearchField = ({ label, placeholder, onSearch }: SearchFieldProps) => {
  const [term, setTerm] = useState('');
  const [error, setError] = useState<string | null>(null);

  const pauseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelPause = () => {
    if (pauseTimer.current !== null) {
      clearTimeout(pauseTimer.current);
      pauseTimer.current = null;
    }
  };

  // A timer that fires after the field is gone would search for nothing.
  useEffect(() => cancelPause, []);

  const search = (value: string) => {
    cancelPause();
    const searchError = getSearchError(value);
    setError(searchError);
    if (!searchError) {
      onSearch(value.trim());
    }
  };

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const nextTerm = event.target.value;
    setTerm(nextTerm);
    // The error belongs to what was searched: typing again dismisses it, and
    // it comes back after the pause if the term is still not valid.
    setError(null);
    cancelPause();
    // Clearing the field restores the full list at once.
    if (nextTerm === '') {
      onSearch('');
      return;
    }
    pauseTimer.current = setTimeout(() => search(nextTerm), SEARCH_DEBOUNCE_MS);
  };

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    search(term);
  };

  return (
    <form role="search" className={styles.search} onSubmit={handleSubmit}>
      <SearchInput
        value={term}
        onChange={handleChange}
        aria-label={label}
        placeholder={placeholder}
        autoComplete="off"
        helperText={error ?? ''}
        status={error ? 'error' : 'default'}
      />
    </form>
  );
};

export default SearchField;
