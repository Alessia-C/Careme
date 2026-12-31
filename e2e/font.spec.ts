import { test, expect } from './test';
import { mockNoSession } from './helpers';

// Open Sans is served from our own origin (docs/features/font.md): a visit
// must not call Google, and the weights and accents the app uses must come
// from the self-hosted files.
const GOOGLE_FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const WEIGHTS = [300, 400, 600, 700];
// Latin accents, and a letter only the latin-ext file has.
const SAMPLE_TEXT = 'è ñ ł';

test('the font is self-hosted: no request goes to Google', async ({ page }) => {
  await mockNoSession(page);
  const googleRequests: string[] = [];
  page.on('request', (request) => {
    const { hostname } = new URL(request.url());
    if (GOOGLE_FONT_HOSTS.includes(hostname)) {
      googleRequests.push(request.url());
    }
  });

  await page.goto('/login');
  await page.evaluate(() => document.fonts.ready);

  expect(googleRequests).toEqual([]);
});

test('every weight and accent the app uses is served by Open Sans', async ({
  page,
}) => {
  await mockNoSession(page);
  await page.goto('/login');

  const loaded = await page.evaluate(
    async ({ weights, text }) => {
      const results: Record<string, boolean> = {};
      // check() is also true for a family nobody declared, so a missing
      // @font-face must be caught here: both files have to be loaded.
      const faces = [...document.fonts].filter(
        (face) => face.family.replace(/"/g, '') === 'Open Sans',
      );
      for (const weight of weights) {
        const font = `${weight} 16px "Open Sans"`;
        // load() fetches the woff2 files whose unicode-range covers the text,
        // check() is true only when they are there: a fallback font fails it.
        await document.fonts.load(font, text);
        results[weight] = document.fonts.check(font, text);
      }
      return {
        results,
        loadedFiles: faces.filter((face) => face.status === 'loaded').length,
      };
    },
    { weights: WEIGHTS, text: SAMPLE_TEXT },
  );

  expect(loaded.loadedFiles).toBe(2);
  expect(loaded.results).toEqual({
    300: true,
    400: true,
    600: true,
    700: true,
  });
});
