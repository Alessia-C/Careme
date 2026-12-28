import { createClient, type PostgrestError } from '@supabase/supabase-js';
import type { Response } from 'express';
import { PRODUCT_LIMIT_ERROR_CODE } from '../../shared/products.js';
import { sendTooManyRequests } from './http.js';

// The server has no storage and must not keep or refresh sessions between
// requests: every request builds its own client.
const serverAuthOptions = {
  persistSession: false,
  autoRefreshToken: false,
};

const RATE_LIMIT_CODES = [
  'over_email_send_rate_limit',
  'over_request_rate_limit',
];

// Supabase limits are project-wide, not a server fault: callers answer 429
// instead of a 500 that would also pollute Sentry.
export function isRateLimitError(error: { code?: string } | null): boolean {
  return error?.code !== undefined && RATE_LIMIT_CODES.includes(error.code);
}

// The products limit trigger raises its own SQLSTATE, so the API can answer
// 409 for the race the early count cannot see.
export function isProductLimitError(error: { code?: string } | null): boolean {
  return error?.code === PRODUCT_LIMIT_ERROR_CODE;
}

// For a failed query: answers 429 on a rate limit, otherwise rethrows the same
// object, so errorHandler answers 500 and Sentry can still scrub the row data.
export function sendQueryError(res: Response, error: PostgrestError) {
  if (isRateLimitError(error)) {
    return sendTooManyRequests(res);
  }
  throw error;
}

function readSupabaseEnv() {
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new Error('Missing Supabase environment variables');
  }

  return { supabaseUrl, supabaseAnonKey };
}

// For anonymous actions (signup, login): no user, so RLS sees auth.uid() null.
export function createAnonClient() {
  const { supabaseUrl, supabaseAnonKey } = readSupabaseEnv();
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: serverAuthOptions,
  });
}

// Acts as the caller: Postgres receives the JWT, so RLS always applies.
// Never cache the result at module level: serverless instances are reused
// across requests and another user's token could leak.
export function createUserClient(accessToken: string) {
  const { supabaseUrl, supabaseAnonKey } = readSupabaseEnv();
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: serverAuthOptions,
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
}

type NewAuthUser = { email: string; firstName: string; lastName: string };

// Service role: bypasses RLS, so only the two Auth admin calls are exposed and
// the client itself (with .from and .rpc) never leaves this function. The caller
// must have checked that the requester is an admin.
export function createAdminClient() {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Missing Supabase environment variables');
  }

  const { admin } = createClient(supabaseUrl, serviceRoleKey, {
    auth: serverAuthOptions,
  }).auth;

  return {
    // The attributes are listed one by one, so a password, a role or any other
    // field of a wider object can never reach Supabase. The email is confirmed
    // and only the names go in the metadata, which handle_new_user reads.
    createUser: ({ email, firstName, lastName }: NewAuthUser) =>
      admin.createUser({
        email,
        email_confirm: true,
        user_metadata: { first_name: firstName, last_name: lastName },
      }),
    deleteUser: (userId: string) => admin.deleteUser(userId),
  };
}
