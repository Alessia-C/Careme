// @vitest-environment node
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import SwaggerParser from '@apidevtools/swagger-parser';
import type { Router } from 'express';
import { describe, expect, it } from 'vitest';
import { accountRouter } from '../account/_router.js';
import { authRouter } from '../auth/_router.js';
import { productsRouter } from '../products/_router.js';
import { usersRouter } from '../users/_router.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const SPEC_PATH = join(ROOT, 'docs/api/openapi.yaml');
const HTTP_METHODS = [
  'get',
  'put',
  'post',
  'delete',
  'patch',
  'options',
  'head',
  'trace',
];
const README_PATH = join(ROOT, 'docs/api/README.md');

interface Operation {
  operationId?: string;
  summary?: string;
  tags?: string[];
  responses?: Record<string, unknown>;
  security?: Record<string, string[]>[];
}
interface Spec {
  openapi: string;
  paths: Record<string, Record<string, Operation>>;
  components: { securitySchemes: Record<string, unknown> };
}

// Cast: the parser returns the full OpenAPI union, the tests read this subset.
const loadSpec = async () => (await SwaggerParser.parse(SPEC_PATH)) as Spec;

async function loadOperations() {
  const spec = await loadSpec();
  return Object.entries(spec.paths).flatMap(([path, item]) =>
    Object.entries(item)
      .filter(([method]) => HTTP_METHODS.includes(method))
      .map(([method, operation]) => ({
        key: `${method.toUpperCase()} ${path}`,
        operation,
      })),
  );
}

// The rows of the endpoint table: | `GET` | [`/api/x`](x.md) | Auth | ... |
function readmeEndpoints() {
  const row = /^\| `([A-Z]+)`\s*\| \[`([^`]+)`\]\([^)]*\)\s*\| ([^|]+?)\s*\|/gm;
  return [...readFileSync(README_PATH, 'utf8').matchAll(row)].map(
    ([, method, path, auth]) => ({
      key: `${method} ${toOpenApiPath(path)}`,
      auth,
    }),
  );
}

// Express path syntax (/:id) to OpenAPI path syntax (/{id}).
const toOpenApiPath = (path: string) => path.replace(/:(\w+)/g, '{$1}');

function routerPaths(prefix: string, router: Router): string[] {
  // Cast: Express does not type the internal stack the paths are read from.
  return (router.stack as { route?: { path: string } }[])
    .flatMap((layer) => (layer.route ? [layer.route.path] : []))
    .map((path) => toOpenApiPath(path === '/' ? prefix : prefix + path));
}

// Standalone endpoints are the files of api/ that do not start with "_".
function standalonePaths(): string[] {
  return readdirSync(join(ROOT, 'api'))
    .filter((name) => /^[^_].*\.ts$/.test(name) && !name.endsWith('.test.ts'))
    .map((name) => `/api/${name.replace(/\.ts$/, '')}`);
}

function filesIn(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesIn(path) : [path];
  });
}

describe('docs/api/openapi.yaml', () => {
  it('is a valid OpenAPI 3 document', async () => {
    const spec = await SwaggerParser.validate(SPEC_PATH);
    expect('openapi' in spec && spec.openapi.startsWith('3.')).toBe(true);
  });

  it('documents exactly the paths served by api/', async () => {
    const spec = await loadSpec();
    const served = [
      ...standalonePaths(),
      ...routerPaths('/api/auth', authRouter),
      ...routerPaths('/api/products', productsRouter),
      ...routerPaths('/api/account', accountRouter),
      ...routerPaths('/api/users', usersRouter),
    ];

    expect(Object.keys(spec.paths).sort()).toEqual(served.sort());
  });

  it('documents the same operations as the README table', async () => {
    const operations = await loadOperations();

    expect(operations.map(({ key }) => key).sort()).toEqual(
      readmeEndpoints()
        .map(({ key }) => key)
        .sort(),
    );
  });

  it('gives every operation an id, a summary, a tag and responses', async () => {
    const operations = await loadOperations();
    const ids = operations.map(({ operation }) => operation.operationId);

    for (const { key, operation } of operations) {
      expect(operation.summary, `${key} summary`).toBeTruthy();
      expect(operation.tags?.length, `${key} tags`).toBeGreaterThan(0);
      expect(
        Object.keys(operation.responses ?? {}),
        `${key} responses`,
      ).not.toHaveLength(0);
    }
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('accepts bearer or cookie on every JWT endpoint', async () => {
    const operations = await loadOperations();
    const protectedKeys = readmeEndpoints()
      .filter(({ auth }) => auth === 'JWT')
      .map(({ key }) => key);

    expect(protectedKeys.length).toBeGreaterThan(0);
    for (const key of protectedKeys) {
      const security = operations.find((item) => item.key === key)?.operation
        .security;
      expect(security?.flatMap(Object.keys), key).toEqual(
        expect.arrayContaining(['bearerAuth', 'accessCookie']),
      );
    }
  });

  it('declares the bearer and the cookie authentication', async () => {
    const spec = await loadSpec();

    expect(Object.keys(spec.components.securitySchemes)).toEqual(
      expect.arrayContaining(['bearerAuth', 'accessCookie', 'refreshCookie']),
    );
  });

  it('contains no real token or secret', () => {
    const text = readFileSync(SPEC_PATH, 'utf8');

    // A real JWT is three long base64url parts; the examples are truncated.
    expect(text).not.toMatch(/eyJ[\w-]{20,}\.[\w-]{20,}\.[\w-]{20,}/);
    expect(text).not.toMatch(/sb_secret_|service_role\s*[:=]\s*\S{20,}/);
  });
});

describe('Swagger UI stays out of what is deployed', () => {
  const MENTION = /swagger|openapi/i;
  // The api/ tests may name them (this one does); nothing else may.
  const deployable = [
    ...filesIn(join(ROOT, 'api')).filter((file) => !file.endsWith('.test.ts')),
    ...filesIn(join(ROOT, 'src')).filter((file) => !/\.test\.tsx?$/.test(file)),
    ...filesIn(join(ROOT, 'shared')).filter(
      (file) => !file.endsWith('.test.ts'),
    ),
    ...filesIn(join(ROOT, 'public')),
    join(ROOT, 'index.html'),
    join(ROOT, 'vercel.json'),
    join(ROOT, 'vite.config.ts'),
  ];

  it('is not mentioned by any deployed or bundled file', () => {
    const offenders = deployable.filter((file) =>
      MENTION.test(readFileSync(file, 'utf8')),
    );

    expect(offenders).toEqual([]);
  });
});
