import { apiFetch, UnauthorizedError } from './apiFetch';

export type ApiFailure = { ok: false; reason: 'rate-limited' | 'failed' };

// Network errors become a failure the caller can show. A 401 is not one of
// them: apiFetch throws UnauthorizedError and it is left to propagate, so the
// QueryCache / MutationCache send the user back to /login (see queryClient.ts).
export async function request(path: string, init?: RequestInit) {
  try {
    return await apiFetch(path, init);
  } catch (error) {
    if (error instanceof UnauthorizedError) {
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
