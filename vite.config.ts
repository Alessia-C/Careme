/// <reference types="vitest" />
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Keep in sync with "paths" in tsconfig.json: Vite and Vitest do not read it.
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@shared': fileURLToPath(new URL('./shared', import.meta.url)),
    },
  },
  build: {
    rollupOptions: {
      // maintenance.html is a second page, with no script: it is served when
      // the app cannot be loaded (Firewall redirect during an incident).
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        maintenance: fileURLToPath(
          new URL('./maintenance.html', import.meta.url),
        ),
      },
    },
  },
  test: {
    include: [
      'src/**/*.{test,spec}.{ts,tsx}',
      'shared/**/*.test.{ts,tsx}',
      'api/**/*.test.{ts,tsx}',
      'scripts/**/*.test.ts',
    ],
    maxWorkers: 1,
    environment: 'happy-dom',
    globals: true,
    setupFiles: './src/setupTests.ts',
    env: { VITE_TURNSTILE_SITE_KEY: 'test-site-key' },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      reportsDirectory: './coverage',
      include: ['src/**/*.{ts,tsx}', 'api/**/*.ts', 'shared/**/*.ts'],
      exclude: [
        'src/**/*.{test,spec}.{ts,tsx}',
        'api/**/*.test.ts',
        'shared/**/*.test.ts',
        '**/*.d.ts',
        'src/main.tsx',
        'api/_lib/test-helpers.ts',
      ],
      // The run fails below these totals (issue #94: at least 60% overall).
      thresholds: {
        lines: 60,
        statements: 60,
        functions: 60,
        branches: 60,
      },
    },
  },
});
