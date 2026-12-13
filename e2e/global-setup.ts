import { request } from '@playwright/test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Holds the Vercel bypass cookie, which is a credential: kept outside the
// repository so it can never end up in a commit or in an uploaded artifact.
export const BYPASS_STATE_PATH = join(tmpdir(), 'careme-e2e-bypass.json');

// Preview deployments are behind Vercel Deployment Protection. The secret is
// sent once, to the deployment only: it answers with a cookie that the browsers
// then use. As an extra HTTP header it would reach every origin the pages call.
export default async function globalSetup() {
  const baseURL = process.env.E2E_BASE_URL;
  if (!baseURL) {
    return;
  }
  const secret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  const context = await request.newContext({ baseURL });

  if (secret) {
    await context.get('/', {
      headers: {
        'x-vercel-protection-bypass': secret,
        'x-vercel-set-bypass-cookie': 'true',
      },
      maxRedirects: 0,
    });
  }
  // Fail here, once and clearly, instead of in every test on the Vercel login.
  const response = await context.get('/', { maxRedirects: 0 });
  if (!response.ok()) {
    throw new Error(
      `${baseURL} answered ${response.status()}: if it is protected, set ` +
        'VERCEL_AUTOMATION_BYPASS_SECRET to a valid bypass secret.',
    );
  }

  await context.storageState({ path: BYPASS_STATE_PATH });
  await context.dispose();
}
