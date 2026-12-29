// @vitest-environment node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../', import.meta.url));

function readRepoFile(path: string): string {
  return readFileSync(join(ROOT, path), 'utf8');
}

function auditCommands(workflow: string): string[] {
  return [...workflow.matchAll(/^\s*- run: (npm audit.*)$/gm)].map((match) =>
    match[1].trim(),
  );
}

// Issue #321: one audit step on the whole tree (dev dependencies included),
// failing on high, instead of a high step on runtime and a critical one on dev.
describe('CI audit job', () => {
  it('runs a single npm audit at the high level on the whole tree', () => {
    expect(auditCommands(readRepoFile('.github/workflows/ci.yml'))).toEqual([
      'npm audit --audit-level=high',
    ]);
  });

  it.each(['README.md', 'docs/dev/commands.md'])(
    '%s describes the single audit step',
    (path) => {
      const doc = readRepoFile(path);
      expect(doc).toContain('npm audit --audit-level=high');
      expect(doc).not.toContain('--audit-level=critical');
      expect(doc).not.toContain('npm audit --omit=dev');
    },
  );
});
