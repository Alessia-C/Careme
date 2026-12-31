// Thrown when a protected endpoint answers 401: the session is over. The
// QueryCache / MutationCache `onError` (see queryClient.ts) listens for it.
export class UnauthorizedError extends Error {
  constructor() {
    super('Session expired or invalid');
    this.name = 'UnauthorizedError';
  }
}

// Thrown when the API or Supabase is down. The QueryCache / MutationCache
// `onError` (see queryClient.ts) listens for it, after the retries.
export class ServiceUnavailableError extends Error {
  constructor() {
    super('Service unavailable');
    this.name = 'ServiceUnavailableError';
  }
}

// Only these three mean "the servers are down" (or MAINTENANCE_MODE answers
// 503). A 500 is a bug in one request and keeps its inline error.
const SERVICE_UNAVAILABLE_STATUSES = [502, 503, 504];

export const isServiceUnavailableStatus = (status: number) =>
  SERVICE_UNAVAILABLE_STATUSES.includes(status);

// Shared by apiFetch and by whoever cannot use it. It ignores the 401 on
// purpose: only apiFetch reads it as an expired session.
export function assertAvailable(response: Response) {
  if (isServiceUnavailableStatus(response.status)) {
    throw new ServiceUnavailableError();
  }
}

// Only for protected endpoints, inside a queryFn / mutationFn. The /api/auth/*
// endpoints have their own 401 handling (wrong credentials, session restore),
// so they keep using plain fetch (see authApi.ts).
export async function apiFetch(path: string, init?: RequestInit) {
  const response = await fetch(path, init);
  if (response.status === 401) {
    throw new UnauthorizedError();
  }
  assertAvailable(response);
  return response;
}
