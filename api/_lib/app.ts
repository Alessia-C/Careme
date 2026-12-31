import express, { type Router } from 'express';
import { notFound } from './http.js';
import { maintenance } from './maintenance.js';
import { errorHandler } from './sentry.js';

interface CreateAppOptions {
  prefix: string;
  router: Router;
  bodyLimit: string;
}

// Builds the Express app of one domain. It is exported without listen():
// Vercel runs the app as the function handler, and the tests start it on an
// ephemeral port.
export function createApp({ prefix, router, bodyLimit }: CreateAppOptions) {
  const app = express();

  // Express adds both by default; every API response is personal data.
  app.disable('x-powered-by');
  app.set('etag', false);
  // The app must be case sensitive: the Router's own setting never sees the
  // prefix.
  app.set('case sensitive routing', true);

  // Order matters: the maintenance check first, so a closed site answers 503
  // to everything (also unknown paths and bad bodies) before reading the
  // request; then body parsing, the routes, the catch-all 404 and finally the
  // error handler, which must be the last one. The limit is explicit: the
  // bodies are a few hundred bytes.
  app.use(maintenance);
  app.use(express.json({ limit: bodyLimit }));
  app.use(prefix, router);
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
