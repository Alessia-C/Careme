import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SECURITY_EVENT_TYPES } from './security-events';

describe('security events migration', () => {
  const migrationsDir = join(__dirname, '../supabase/migrations');
  const migration = readdirSync(migrationsDir).find((file) =>
    file.endsWith('_add_security_events.sql'),
  );
  const sql = migration
    ? readFileSync(join(migrationsDir, migration), 'utf8')
    : '';

  it('should exist', () => {
    expect(migration).toBeDefined();
  });

  it('should allow exactly the event types the app knows', () => {
    const quoted = SECURITY_EVENT_TYPES.map((type) => `'${type}'`).join(',');

    // Whitespace is dropped on both sides: the SQL spreads the list on lines.
    expect(sql.replace(/\s+/g, '')).toContain(`check(event_typein(${quoted}))`);
  });

  // The row must outlive the account, like the rows of admin_actions.
  it('should keep the user id without a foreign key', () => {
    expect(sql).toContain('user_id uuid,');
    expect(sql).not.toMatch(/references /i);
  });

  it('should enable RLS and take every privilege from signed-in callers', () => {
    expect(sql).toContain(
      'alter table public.security_events enable row level security;',
    );
    expect(sql).toContain(
      'revoke all on table public.security_events from anon, authenticated;',
    );
    expect(sql).toContain(
      'revoke all on sequence public.security_events_id_seq from anon, authenticated;',
    );
  });

  it('should let only admins read, and nobody write', () => {
    expect(sql).toContain(
      'grant select on table public.security_events to authenticated;',
    );
    expect(sql).toMatch(/for select\s+using \(public\.is_admin\(\)\)/);
    expect(sql).not.toMatch(
      /create policy[^;]*for (insert|update|delete|all)/i,
    );
  });

  it('should purge rows older than 90 days, out of reach of the API', () => {
    expect(sql).toContain("interval '90 days'");
    expect(sql).toContain(
      'revoke execute on function public.purge_security_events() from public, anon, authenticated;',
    );
  });

  it('should schedule the purge with pg_cron', () => {
    expect(sql).toContain('pg_cron');
    expect(sql).toContain('cron.schedule(');
    expect(sql).toContain('public.purge_security_events()');
  });

  // delete_own_account is redefined: its checks must be the ones of the
  // original (20261128100000_add_delete_own_account.sql).
  describe('delete_own_account', () => {
    it('should log the deletion in the same transaction', () => {
      expect(sql).toContain(
        'create or replace function public.delete_own_account()',
      );
      expect(sql).toMatch(
        /insert into public\.security_events \(event_type, user_id\)\s+values \('account_deleted_by_user', caller_id\);/,
      );
    });

    it('should keep the checks of the original function', () => {
      expect(sql).toContain("role = 'user' and status = 'active'");
      expect(sql).toContain('for update;');
      expect(sql).toContain("auth.jwt() ->> 'session_id'");
      expect(sql).toContain('delete from auth.users where id = caller_id;');
      expect(sql).toContain('delete from auth.audit_log_entries');
    });
  });

  it('should leave profiles and products alone', () => {
    expect(sql).not.toMatch(
      /(alter table|policy .* on|trigger .* on) public\.(profiles|products)/i,
    );
  });
});

// The first migration is already applied on the shared project, so the shorter
// retention of the events without a user is a second migration.
describe('security events retention migration', () => {
  const migrationsDir = join(__dirname, '../supabase/migrations');
  const migration = readdirSync(migrationsDir).find((file) =>
    file.endsWith('_shorten_anonymous_security_events_retention.sql'),
  );
  const sql = migration
    ? readFileSync(join(migrationsDir, migration), 'utf8')
    : '';

  it('should exist, after the migration that creates the table', () => {
    const created = readdirSync(migrationsDir).find((file) =>
      file.endsWith('_add_security_events.sql'),
    );

    expect(migration).toBeDefined();
    expect(migration && created && migration > created).toBe(true);
  });

  it('should keep the events without a user for 30 days and the rest for 90', () => {
    const compact = sql.replace(/\s+/g, ' ');

    expect(compact).toContain(
      "user_id is null and created_at < now() - interval '30 days'",
    );
    expect(compact).toContain("created_at < now() - interval '90 days'");
  });

  it('should replace the same function and keep it out of reach of the API', () => {
    expect(sql).toContain(
      'create or replace function public.purge_security_events()',
    );
    expect(sql).toContain("set search_path = ''");
    expect(sql).toContain(
      'revoke execute on function public.purge_security_events() from public, anon, authenticated;',
    );
  });

  it('should not change the table, the job or any other object', () => {
    expect(sql).not.toMatch(/alter table|create table|create policy|cron\./i);
    expect(sql).not.toMatch(/public\.(profiles|products|delete_own_account)/);
  });
});
