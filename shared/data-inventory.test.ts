import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '..');
const migrationsDir = join(root, 'supabase/migrations');

// Tables whose columns hold personal data or data the user typed.
const TABLES = ['profiles', 'products', 'security_events', 'admin_actions'];

const readInventory = (): string => {
  try {
    return readFileSync(join(root, 'docs/legal/data-inventory.md'), 'utf8');
  } catch {
    return '';
  }
};

const allSql = readdirSync(migrationsDir)
  .sort()
  .map((file) => readFileSync(join(migrationsDir, file), 'utf8'))
  .join('\n');

// Column names of `create table public.<table> ( ... );`: each column starts a
// line, the constraints that follow (check, primary key) are not columns.
const columnsOf = (table: string): string[] => {
  const match = allSql.match(
    new RegExp(`create table public\\.${table} \\(([\\s\\S]*?)\\n\\);`),
  );
  if (!match) return [];
  return match[1]
    .split('\n')
    .map((line) => line.match(/^\s{2}([a-z_]+) /)?.[1])
    .filter((name): name is string => Boolean(name))
    .filter((name) => !['check', 'primary', 'constraint'].includes(name));
};

describe('data inventory', () => {
  const inventory = readInventory();

  it('should exist', () => {
    expect(inventory).not.toBe('');
  });

  it.each(TABLES)('should list every column of %s', (table) => {
    const columns = columnsOf(table);

    expect(columns.length).toBeGreaterThan(0);
    for (const column of columns) {
      expect(inventory, `${table}.${column}`).toContain(
        `\`${table}.${column}\``,
      );
    }
  });

  it('should name the third-party services that receive data', () => {
    for (const service of ['Supabase', 'Vercel', 'Sentry']) {
      expect(inventory).toContain(service);
    }
  });

  it('should have no placeholder left', () => {
    expect(inventory).not.toMatch(/TODO|TBD|\[\.\.\.\]/);
  });
});

describe('cookies', () => {
  const authSource = readFileSync(join(root, 'api/_lib/auth.ts'), 'utf8');
  // The prefixed names are the ones used in production; the local dev names
  // are the same without the prefix.
  const cookieNames = [
    ...authSource.matchAll(/'(__(?:Host|Secure)-[a-z-]+)'/g),
  ].map((match) => match[1]);

  it('should find the session cookies in the API', () => {
    expect(cookieNames.length).toBeGreaterThan(0);
  });

  it.each(cookieNames)('should list the cookie %s', (name) => {
    expect(readInventory()).toContain(`\`${name}\``);
  });

  it('should state that no consent banner is needed', () => {
    expect(readInventory()).toMatch(/no (consent )?banner/i);
  });
});

describe('retention periods', () => {
  // The last migration that defines the purge is the one in force.
  const purgeMigrations = readdirSync(migrationsDir)
    .sort()
    .map((file) => readFileSync(join(migrationsDir, file), 'utf8'))
    .filter((sql) => sql.includes('function public.purge_security_events()'));
  const purgeSql = purgeMigrations[purgeMigrations.length - 1];

  const daysIn = (text: string): number[] =>
    [...text.matchAll(/(\d+) days/g)].map((match) => Number(match[1]));

  const distinct = (days: number[]): number[] =>
    [...new Set(days)].sort((a, b) => a - b);

  const databaseDays = distinct(daysIn(purgeSql ?? ''));

  it('should find the purge in the migrations', () => {
    expect(databaseDays.length).toBeGreaterThan(0);
  });

  it.each([
    [
      'the privacy policy',
      'src/components/PrivacyPolicyModal/PrivacyPolicyModal.tsx',
    ],
    ['the data inventory', 'docs/legal/data-inventory.md'],
  ])('should state in %s the days the database keeps events', (_name, file) => {
    // JSX breaks lines inside a sentence: a "30\ndays" still counts.
    const text = readFileSync(join(root, file), 'utf8').replace(/\s+/g, ' ');

    expect(distinct(daysIn(text))).toEqual(databaseDays);
  });
});
