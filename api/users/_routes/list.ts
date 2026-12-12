import type { Request, Response } from 'express';
import {
  requireAccessToken,
  withAuth,
  type AuthContext,
} from '../../_lib/auth.js';
import { createUserClient, sendQueryError } from '../../_lib/supabase.js';
import { sendAdminRequired } from '../../_lib/users.js';
import { invalid, type Parsed } from '../../_lib/validation.js';
import { USERS_DEFAULT_LIMIT, USERS_MAX_LIMIT } from '../../../shared/users.js';
import { getSearchError } from '../../../shared/search.js';
import { isObject } from '../../../shared/validation.js';

// Matches the \d{1,9} of parseIntegerParam.
const MAX_OFFSET = 999_999_999;

type Page = { limit: number; offset: number };
type ListParams = Page & { search: string | null };

// Same rules as the product list: a repeated parameter (?a=1&a=2) arrives as an
// array, and anything that is not a plain digit string is invalid.
function parseIntegerParam(
  rawValue: unknown,
  defaultValue: number,
  min: number,
  max: number,
): number | undefined {
  if (rawValue === undefined) {
    return defaultValue;
  }
  if (typeof rawValue !== 'string' || !/^\d{1,9}$/.test(rawValue)) {
    return undefined;
  }
  const parsedValue = Number(rawValue);
  return parsedValue >= min && parsedValue <= max ? parsedValue : undefined;
}

function parsePage(query: Request['query']): Parsed<Page> {
  const limit = parseIntegerParam(
    query.limit,
    USERS_DEFAULT_LIMIT,
    1,
    USERS_MAX_LIMIT,
  );
  if (limit === undefined) {
    return invalid(`Limit must be between 1 and ${USERS_MAX_LIMIT}`);
  }
  const offset = parseIntegerParam(query.offset, 0, 0, MAX_OFFSET);
  if (offset === undefined) {
    return invalid('Offset must be a non-negative integer');
  }
  return { ok: true, value: { limit, offset } };
}

// Same rules as the product list. A blank search counts as a missing one, and
// the term is never logged or echoed in an error: it can be an email.
function parseSearch(rawValue: unknown): Parsed<string | null> {
  if (rawValue === undefined) {
    return { ok: true, value: null };
  }
  if (typeof rawValue !== 'string') {
    return invalid('Search must be a string');
  }
  const trimmedSearch = rawValue.trim();
  const searchError = getSearchError(trimmedSearch);
  if (searchError) {
    return invalid(searchError);
  }
  return { ok: true, value: trimmedSearch === '' ? null : trimmedSearch };
}

function parseListParams(query: Request['query']): Parsed<ListParams> {
  const parsedPage = parsePage(query);
  if (!parsedPage.ok) {
    return parsedPage;
  }
  const parsedSearch = parseSearch(query.search);
  if (!parsedSearch.ok) {
    return parsedSearch;
  }
  return {
    ok: true,
    value: { ...parsedPage.value, search: parsedSearch.value },
  };
}

async function listUsers(req: Request, res: Response, auth: AuthContext) {
  // The response holds the emails of other people: no cache may keep it.
  res.setHeader('Cache-Control', 'no-store');

  // Fails closed: only the 'admin' role may go on. The database function checks
  // it again, together with the account status and the session.
  if (auth.role !== 'admin') {
    return sendAdminRequired(res);
  }

  const parsedParams = parseListParams(req.query);
  if (!parsedParams.ok) {
    return res.status(400).json({ message: parsedParams.message });
  }
  const { limit, offset, search } = parsedParams.value;

  // Acts as the caller, never with the service role. The casts are the same
  // justified exception as for is_active: the generated DB types are still
  // empty.
  const supabase = createUserClient(requireAccessToken(req));
  const { data, error } = await supabase.rpc(
    'list_users' as never,
    { p_limit: limit, p_offset: offset, p_search: search } as never,
  );
  if (error) {
    return sendQueryError(res, error);
  }

  // The role or the session changed after withAuth read them.
  const result: unknown = data;
  if (result === null) {
    return sendAdminRequired(res);
  }
  if (
    !isObject(result) ||
    !Array.isArray(result.users) ||
    typeof result.total !== 'number'
  ) {
    throw new Error('Unexpected list_users result');
  }

  return res.status(200).json({ users: result.users, total: result.total });
}

// The method is checked by withMethods in _router.ts.
export default withAuth(listUsers);
