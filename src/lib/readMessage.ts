import { isObject } from '../../shared/validation';

// The `message` field of an error body, or null when there is none.
export async function readMessage(response: Response): Promise<string | null> {
  // json() rejects on a malformed body.
  const body: unknown = await response.json().catch(() => null);
  return isObject(body) && typeof body.message === 'string'
    ? body.message
    : null;
}
