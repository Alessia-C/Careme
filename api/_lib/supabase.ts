import { createClient, type PostgrestError } from '@supabase/supabase-js';
import type { Response } from 'express';
import type { ApiSecurityEventType } from '../../shared/security-events.js';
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

// Secret key (sb_secret_...), the only one Supabase accepts with Sb-Forwarded-For
// (the legacy service_role key is not supported). It bypasses RLS, so only the
// Auth calls the public endpoints use are exposed, and the client itself (with
// .from and .rpc) never leaves this function. Without the header every user
// reaches Supabase from the same Vercel IP and shares one rate limit bucket.
// admin.signOut only revokes the session of the JWT it is given.
// Null ip (no trusted header) sends no header: the request still works.
export function createAuthClient(ip: string | null) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !secretKey) {
    throw new Error('Missing Supabase environment variables');
  }

  const { auth } = createClient(supabaseUrl, secretKey, {
    auth: serverAuthOptions,
    global: { headers: ip ? { 'Sb-Forwarded-For': ip } : {} },
  });

  return {
    auth: {
      signUp: (...args: Parameters<typeof auth.signUp>) => auth.signUp(...args),
      signInWithPassword: (
        ...args: Parameters<typeof auth.signInWithPassword>
      ) => auth.signInWithPassword(...args),
      resetPasswordForEmail: (
        ...args: Parameters<typeof auth.resetPasswordForEmail>
      ) => auth.resetPasswordForEmail(...args),
      refreshSession: (...args: Parameters<typeof auth.refreshSession>) =>
        auth.refreshSession(...args),
      setSession: (...args: Parameters<typeof auth.setSession>) =>
        auth.setSession(...args),
      updateUser: (...args: Parameters<typeof auth.updateUser>) =>
        auth.updateUser(...args),
      admin: {
        // Without a JWT the library would send the secret key as the bearer, so
        // the guard lives here and not in every caller.
        signOut: (...args: Parameters<typeof auth.admin.signOut>) => {
          if (!args[0]) {
            throw new Error('admin.signOut needs the JWT of the session');
          }
          return auth.admin.signOut(...args);
        },
      },
    },
  };
}

export type AuthClient = ReturnType<typeof createAuthClient>;

type NewAuthUser = { email: string; firstName: string; lastName: string };

type NewSecurityEvent = {
  eventType: ApiSecurityEventType;
  userId: string | null;
  ip: string | null;
};

// A block bans the user for one year (8760 hours). The ban then expires on its
// own, but profiles.status stays 'blocked', so withAuth and RLS keep refusing
// the user: only Supabase's own refusal of login and refresh lapses.
const BAN_DURATION = '8760h';

// The log is awaited inside endpoints that answer a login, a reset or a password
// change: a database that hangs must not hold them until the function times out.
const SECURITY_EVENT_TIMEOUT_MS = 3000;

// Service role: bypasses RLS, so only the four Auth admin calls and the insert
// of a security event are exposed, and the client itself (with .from and .rpc)
// never leaves this function. The Auth calls need the caller to have checked
// that the requester is an admin. The insert is the one way the API writes to
// security_events, for every event, whoever the user is: no signed-in role has
// a write policy on that table, so nobody can forge an entry in their own name.
// The caller says what happened and the three columns are fixed here.
export function createAdminClient() {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Missing Supabase environment variables');
  }

  const client = createClient(supabaseUrl, serviceRoleKey, {
    auth: serverAuthOptions,
  });
  const { admin } = client.auth;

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
    // Only the ban duration is sent, so no other attribute of the user (email,
    // password, role) can be changed through these two.
    banUser: (userId: string) =>
      admin.updateUserById(userId, { ban_duration: BAN_DURATION }),
    unbanUser: (userId: string) =>
      admin.updateUserById(userId, { ban_duration: 'none' }),
    // Insert only, in one table, with the three columns listed one by one: no
    // other field of a wider object can reach the log. The cast is the same
    // justified exception as for the other tables: the generated DB types are
    // still empty.
    logSecurityEvent: ({ eventType, userId, ip }: NewSecurityEvent) =>
      client
        .from('security_events' as never)
        .insert({
          event_type: eventType,
          user_id: userId,
          ip,
        } as never)
        .abortSignal(AbortSignal.timeout(SECURITY_EVENT_TIMEOUT_MS)),
  };
}
