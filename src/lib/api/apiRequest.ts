import {
  apiFetch,
  ServiceUnavailableError,
  UnauthorizedError,
} from './apiFetch';

export type ApiFailure = { ok: false; reason: 'rate-limited' | 'failed' };

const isAbortError = (error: unknown) =>
  error instanceof DOMException && error.name === 'AbortError';

// Network errors become a failure the caller can show. A 401 is not one of
// them: apiFetch throws UnauthorizedError and it is left to propagate, so the
// QueryCache / MutationCache send the user back to /login (see queryClient.ts).
// A 502, 503 or 504 propagates too, so they show the unavailable page instead.
// An abort is not one either: the caller cancelled on purpose (React Query does
// it when a newer search replaces the request), so it propagates and is never
// shown as a failure.
export async function request(path: string, init?: RequestInit) {
  try {
    return await apiFetch(path, init);
  } catch (error) {
    if (
      error instanceof UnauthorizedError ||
      error instanceof ServiceUnavailableError ||
      isAbortError(error)
    ) {
      throw error;
    }
    return null;
  }
}

export function toFailure(response: Response | null): ApiFailure {
  return {
    ok: false,
    reason: response?.status === 429 ? 'rate-limited' : 'failed',
  };
}
