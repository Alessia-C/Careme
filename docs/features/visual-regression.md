# Visual regression

Screenshot tests of the main screens, so that an unintended change of the layout or the styles fails CI.

|               |                                                      |
| ------------- | ---------------------------------------------------- |
| **Status**    | In progress                                          |
| **Issue**     | [#91](https://github.com/Alessia-C/Careme/issues/91) |
| **Users**     | None (developers, in CI)                             |
| **Pages**     | All the screens listed below                         |
| **Endpoints** | None (the API is always mocked)                      |

## Behavior

Each test is tagged `@visual`, opens a screen with mocked API responses and compares it with a baseline in `e2e/__screenshots__/chromium/visual.spec.ts/`. A difference above the threshold in `playwright.config.ts` fails the `E2E / e2e` job.

### Screens

All of them are captured in Chromium, on the desktop viewport.

| Baseline              | Screen or state                   | Session |
| --------------------- | --------------------------------- | ------- |
| `login.png`           | `/login`                          | none    |
| `signup.png`          | `/signup`                         | none    |
| `forgot-password.png` | `/forgot-password`                | none    |
| `reset-password.png`  | `/reset-password`                 | none    |
| `product-list.png`    | `/` with a fixed list of products | user    |
| `product-detail.png`  | Product detail drawer, read mode  | user    |
| `product-update.png`  | Product detail drawer, edit mode  | user    |
| `profile.png`         | Profile drawer                    | user    |
| `user-list.png`       | `/` as admin, table of users      | admin   |
| `user-detail.png`     | User detail drawer                | admin   |
| `user-update.png`     | User detail drawer, update form   | admin   |

## Business rules

- Baselines are generated on Linux only: screenshots differ between operating systems. The tests run only in CI (`grepInvert` locally) and not in the `e2e-preview` job.
- Baselines exist for Chromium only. The visual tests are skipped in Firefox and WebKit to keep the number of images to review small.
- Data in the mocks is fixed and has no dates, so a screenshot never changes between runs. Unstable elements are masked.

## Data

None.

## Security and access

- The mocks contain no real data.
- The job that updates the baselines (label `update-snapshots`) uses no secrets.

## Tests

- E2E tests: [`e2e/visual.spec.ts`](../../e2e/visual.spec.ts)

## Open decisions

- None.

## Changelog

| Date       | Change                          | PR  |
| ---------- | ------------------------------- | --- |
| 2026-12-19 | List of the screens (plan only) | TBD |
