import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { ACCOUNT_LIMIT_ERROR_CODE, MAX_ACCOUNTS } from './accounts';

describe('accounts limit migration', () => {
  const migrationsDir = join(__dirname, '../supabase/migrations');
  const migration = readdirSync(migrationsDir).find((file) =>
    file.endsWith('_add_profiles_limit_trigger.sql'),
  );
  const sql = migration
    ? readFileSync(join(migrationsDir, migration), 'utf8')
    : '';

  it('should exist', () => {
    expect(migration).toBeDefined();
  });

  it('should use the same limit as MAX_ACCOUNTS', () => {
    expect(sql).toContain(`) >= ${MAX_ACCOUNTS} then`);
    expect(sql).toContain(`(max ${MAX_ACCOUNTS})`);
  });

  it('should raise the error code the API maps to a closed signup', () => {
    expect(sql).toContain(`errcode = '${ACCOUNT_LIMIT_ERROR_CODE}'`);
  });

  it('should take a lock so concurrent inserts cannot pass the count', () => {
    expect(sql).toContain('pg_advisory_xact_lock');
  });

  it('should not wait on the lock for more than a few seconds', () => {
    expect(sql).toContain("set_config('lock_timeout', '5s', true)");
    expect(sql.indexOf('lock_timeout')).toBeLessThan(
      sql.indexOf('perform pg_advisory_xact_lock'),
    );
  });

  it('should run before every insert on profiles', () => {
    expect(sql).toMatch(/before insert on public\.profiles/);
  });

  it('should count all the profiles, whoever the caller is', () => {
    expect(sql).toMatch(/security definer/);
    expect(sql).toContain("set search_path = ''");
  });

  it('should not touch the privilege rules of profiles', () => {
    const code = sql
      .split('\n')
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');
    expect(code).not.toMatch(
      /handle_new_user|prevent_privilege_change|policy/i,
    );
  });
});
