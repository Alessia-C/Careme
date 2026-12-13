import { test as base, expect } from '@playwright/test';

export { expect };

// Every spec imports `test` from here. On a deployment /api/* is the real
// backend, on the shared database: a request no mock answers is stopped, and
// fails the test, locally too. The routes of a page win over this one.
export const test = base.extend<{ blockUnmockedApi: void }>({
  blockUnmockedApi: [
    async ({ context }, run) => {
      const unmocked: string[] = [];
      await context.route(
        (url) => url.pathname.startsWith('/api/'),
        (route) => {
          const request = route.request();
          unmocked.push(
            `${request.method()} ${new URL(request.url()).pathname}`,
          );
          return route.abort();
        },
      );

      await run();

      expect(unmocked, 'API requests without a mock').toEqual([]);
    },
    { auto: true },
  ],
});
