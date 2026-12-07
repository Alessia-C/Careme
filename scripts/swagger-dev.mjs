// Local-only Swagger UI for docs/api/openapi.yaml (`npm run docs:api`).
// It is not part of api/ or of the Vite build, listens on the loopback
// interface only and refuses to start on a deployed environment.
// /api/* is forwarded to `vercel dev`, so that "Try it out" is same-origin
// (the API has no CORS headers) and the session cookies work.
import { readFile } from 'node:fs/promises';
import { createServer, request } from 'node:http';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath, pathToFileURL, URL } from 'node:url';
import swaggerUiDist from 'swagger-ui-dist';

const HOST = '127.0.0.1';
const PORT = 3001;
const API_ORIGIN = 'http://localhost:3000';

const SPEC_FILE = fileURLToPath(
  new URL('../docs/api/openapi.yaml', import.meta.url),
);

// Reading is the default: there is one Supabase project, shared with
// production, so writing needs `npm run docs:api -- --allow-writes`.
const READ_METHODS = ['GET', 'HEAD'];

// Not on the forwarded answers: those keep the headers of the API.
const SECURITY_HEADERS = {
  'x-frame-options': 'DENY',
  'content-security-policy': "frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
};

function page(allowWrites) {
  const methods = allowWrites ? ['get', 'put', 'post', 'delete'] : ['get'];
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Careme API (local)</title>
    <link rel="stylesheet" href="/swagger-ui.css" />
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="/swagger-ui-bundle.js"></script>
    <script>
      SwaggerUIBundle({
        url: '/openapi.yaml',
        dom_id: '#swagger-ui',
        supportedSubmitMethods: ${JSON.stringify(methods)},
      });
    </script>
  </body>
</html>`;
}

export function assertLocalOnly(env) {
  const deployed = env.VERCEL_ENV && env.VERCEL_ENV !== 'development';
  if (deployed || env.NODE_ENV === 'production') {
    throw new Error(
      'Swagger UI is for local development only: refusing to start',
    );
  }
}

// Fixed list of served files: a request never chooses a path on disk.
function staticFile(url) {
  const asset = (name) => join(swaggerUiDist.absolutePath(), name);
  const files = {
    '/openapi.yaml': [SPEC_FILE, 'application/yaml'],
    '/swagger-ui.css': [asset('swagger-ui.css'), 'text/css'],
    '/swagger-ui-bundle.js': [asset('swagger-ui-bundle.js'), 'text/javascript'],
  };
  return Object.hasOwn(files, url) ? files[url] : null;
}

function reply(res, status, type, body) {
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'content-type': `${type}; charset=utf-8`,
  });
  res.end(body);
}

function forwardToApi(req, res, apiOrigin) {
  const target = new URL(apiOrigin);
  const upstream = request(
    {
      hostname: target.hostname,
      port: target.port,
      path: req.url,
      method: req.method,
      headers: { ...req.headers, host: target.host },
    },
    (answer) => {
      res.writeHead(answer.statusCode, answer.headers);
      answer.pipe(res);
    },
  );
  upstream.on('error', () => {
    reply(
      res,
      502,
      'application/json',
      JSON.stringify({
        message: `API not reachable: start vercel dev (${apiOrigin})`,
      }),
    );
  });
  req.pipe(upstream);
}

async function handle(req, res, { apiOrigin, allowWrites }) {
  // A page of another site that resolves its name to 127.0.0.1 (DNS
  // rebinding) must not reach the API through this proxy.
  const port = req.socket.localPort;
  if (![`${HOST}:${port}`, `localhost:${port}`].includes(req.headers.host)) {
    return reply(res, 403, 'text/plain', 'Forbidden');
  }
  if (req.url.startsWith('/api/')) {
    if (!allowWrites && !READ_METHODS.includes(req.method)) {
      return reply(
        res,
        405,
        'application/json',
        JSON.stringify({
          message: 'Writes are disabled: restart with --allow-writes',
        }),
      );
    }
    return forwardToApi(req, res, apiOrigin);
  }
  if (req.url === '/') {
    return reply(res, 200, 'text/html', page(allowWrites));
  }

  const file = staticFile(req.url);
  if (!file) return reply(res, 404, 'text/plain', 'Not found');
  const [path, type] = file;
  return reply(res, 200, type, await readFile(path));
}

export function createHandler({ apiOrigin = API_ORIGIN, allowWrites = false }) {
  return (req, res) => {
    handle(req, res, { apiOrigin, allowWrites }).catch((error) => {
      process.stderr.write(`${error}\n`);
      reply(res, 500, 'text/plain', 'Internal server error');
    });
  };
}

function main() {
  assertLocalOnly(process.env);
  const allowWrites = process.argv.includes('--allow-writes');
  createServer(createHandler({ allowWrites })).listen(PORT, HOST, () => {
    const mode = allowWrites
      ? 'writes ENABLED: calls change real data'
      : 'read only';
    process.stdout.write(`Swagger UI: http://${HOST}:${PORT} (${mode})\n`);
  });
}

const isEntryPoint =
  process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;
if (isEntryPoint) main();
