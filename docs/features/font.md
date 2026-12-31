# Font

The app text is set in Open Sans, served from Careme's own origin. No font provider receives the visitor's IP address, and the CSP needs no font origin.

|               |                                                        |
| ------------- | ------------------------------------------------------ |
| **Status**    | In progress                                            |
| **Issue**     | [#320](https://github.com/Alessia-C/Careme/issues/320) |
| **Users**     | Anonymous, Logged-in user, Admin                       |
| **Pages**     | All pages                                              |
| **Endpoints** | None                                                   |

## Behavior

- The page shows text in a fallback font first, then swaps to Open Sans when the file has loaded (`font-display: swap`): the text is never hidden.
- Open Sans is a variable font: one file covers every weight from 300 to 800. The weights the app uses are listed in `tokens.css`.
- Two files, split with the same `unicode-range` lines Google uses: `latin` (always needed) and `latin-ext` (downloaded only when a page contains such a letter, for example «ł»).
- Italic is not used, so no italic file exists.

## Business rules

- No request goes to `fonts.googleapis.com` or `fonts.gstatic.com`, in the app or in `index.html`.
- The font files are fingerprinted by the build and cached for one year (`/assets/*` rule in `vercel.json`).
- The font license (SIL OFL) is kept next to the files.

## Data

None. The files are static assets: [`src/assets/fonts/`](../../src/assets/fonts/) (woff2 files and `OFL.txt`), declared in [`src/styles/fonts.css`](../../src/styles/fonts.css) and imported in `src/main.tsx`. Version: v44 of the Google Fonts release.

## Security and access

- `font-src 'self'` in the CSP (`vercel.json`): a font from another origin would be reported.
- Nothing is sent to a third party, which is why the font needs no mention in the privacy policy beyond the data inventory ([`data-inventory.md`](../legal/data-inventory.md)) and the cookie inventory ([`cookies.md`](cookies.md)).

## Tests

- Unit tests: [`src/styles/fonts.test.ts`](../../src/styles/fonts.test.ts) (no Google in `index.html` and `fonts.css`, both files and weights declared, license present), [`api/_lib/vercel-headers.test.ts`](../../api/_lib/vercel-headers.test.ts) (CSP and one-year cache for `/assets/`).
- E2E tests: [`e2e/font.spec.ts`](../../e2e/font.spec.ts) (no request to Google; both files loaded; weights 300, 400, 600 and 700 and accented letters served by Open Sans). [`e2e/cookies.spec.ts`](../../e2e/cookies.spec.ts) also fails on any request to a foreign host.
- Visual baselines: [`e2e/visual.spec.ts`](../../e2e/visual.spec.ts) passes against the existing Chromium baselines with the self-hosted font, none was updated (checked locally on macOS on 2026-12-31; CI on Linux is the reference).

## Open decisions

- Preload of the `latin` file and a size-adjusted fallback font, to reduce the swap shift. To be decided only with numbers: `e2e/perf.spec.ts` needs a deployment (`E2E_BASE_URL` and `PERF_AUDIT=1`), so it is measured there, with and without the preload. If the preload is kept, it must work with the CSP.

## Changelog

| Date       | Change                                       | PR   |
| ---------- | -------------------------------------------- | ---- |
| 2026-12-30 | Open Sans self-hosted, CSP `font-src 'self'` | #343 |
| 2026-12-31 | E2E tests and this document                  | #347 |
