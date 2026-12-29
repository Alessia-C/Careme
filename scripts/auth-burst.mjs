// Manual check for the Vercel Firewall rate limiting rule on /api/auth
// (docs/architecture/backend.md, "Rate limiting"). It sends a burst of failed
// logins from this machine's IP and reports the status codes.
//
// Usage: node scripts/auth-burst.mjs <preview-url> [requests]
//
// Run it only against a preview deployment, never against production and never
// from CI: the rule counts per IP, so a CI runner IP would get blocked.
// Previews are behind Deployment Protection: set VERCEL_AUTOMATION_BYPASS_SECRET.

import process from 'node:process';

const DEFAULT_REQUESTS = 40;
const CONCURRENCY = 5;
// A fake address that cannot belong to a real account.
const FAKE_CREDENTIALS = {
  email: 'rate-limit-burst@example.invalid',
  password: 'not-a-real-password',
};

function parseArgs(argv) {
  const [url, count] = argv;
  if (!url) {
    throw new Error(
      'Usage: node scripts/auth-burst.mjs <preview-url> [requests]',
    );
  }
  const baseUrl = new URL(url);
  if (baseUrl.protocol !== 'https:') {
    throw new Error('The target must be an https preview deployment URL.');
  }
  const requests = count === undefined ? DEFAULT_REQUESTS : Number(count);
  if (!Number.isInteger(requests) || requests < 1) {
    throw new Error('requests must be a positive integer.');
  }
  return { baseUrl, requests };
}

function buildHeaders() {
  const headers = { 'content-type': 'application/json' };
  const bypassSecret = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  if (bypassSecret) {
    headers['x-vercel-protection-bypass'] = bypassSecret;
  }
  return headers;
}

async function sendLogin(loginUrl, headers) {
  const response = await fetch(loginUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify(FAKE_CREDENTIALS),
  });
  return response.status;
}

async function runBurst(loginUrl, requests) {
  const headers = buildHeaders();
  const statuses = new Array(requests);
  let next = 0;

  async function worker() {
    while (next < requests) {
      const index = next++;
      statuses[index] = await sendLogin(loginUrl, headers);
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return statuses;
}

function countByStatus(statuses) {
  const counts = {};
  for (const status of statuses) {
    counts[status] = (counts[status] ?? 0) + 1;
  }
  return counts;
}

async function main() {
  const { baseUrl, requests } = parseArgs(process.argv.slice(2));
  const loginUrl = new URL('/api/auth/login', baseUrl);

  console.log(`Sending ${requests} failed logins to ${loginUrl.href}`);
  const statuses = await runBurst(loginUrl, requests);

  console.log('Status codes:', countByStatus(statuses));
  const firstLimited = statuses.indexOf(429);
  if (firstLimited === -1) {
    console.error(
      'No 429: the rule is missing, in Log mode or above the burst.',
    );
    process.exitCode = 1;
    return;
  }
  console.log(`First 429 at request ${firstLimited + 1}.`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
