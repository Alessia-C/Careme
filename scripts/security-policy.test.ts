// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

function readRepoFile(path: string): string {
  return readFileSync(join(ROOT, path), 'utf8');
}

function listMarkdownFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap(
    (entry) => {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) return listMarkdownFiles(path);
      return entry.name.endsWith('.md') ? [path] : [];
    },
  );
}

// Issue #305: no personal contact in the public repository.
const PUBLIC_DOCS = ['SECURITY.md', 'README.md', ...listMarkdownFiles('docs')];
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
// The GitHub handle is part of every repository URL, so it cannot be removed.
const HANDLE = /Alessia-C/g;
// GitHub noreply addresses and the reserved example.com used in the API docs.
const ALLOWED_EMAIL = /@(?:users\.noreply\.github\.com|example\.com)$/;

describe('security policy', () => {
  it('is linked from the README', () => {
    expect(readRepoFile('README.md')).toContain('](SECURITY.md)');
  });

  it('points to the private vulnerability report form', () => {
    expect(readRepoFile('SECURITY.md')).toContain(
      'https://github.com/Alessia-C/Careme/security/advisories/new',
    );
  });

  it.each([
    'Supported versions',
    'Reporting a vulnerability',
    'What to expect',
    'Out of scope',
  ])('has the section "%s"', (title) => {
    expect(readRepoFile('SECURITY.md')).toMatch(
      new RegExp(`^## ${title}$`, 'm'),
    );
  });

  it.each(PUBLIC_DOCS)('%s has no personal email', (path) => {
    const emails = readRepoFile(path).match(EMAIL) ?? [];
    expect(emails.filter((email) => !ALLOWED_EMAIL.test(email))).toEqual([]);
  });

  it.each(PUBLIC_DOCS)('%s has no personal name', (path) => {
    expect(readRepoFile(path).replace(HANDLE, '')).not.toMatch(/alessia/i);
  });
});
