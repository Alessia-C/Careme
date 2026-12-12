import * as Sentry from '@sentry/node';
import type { NextFunction, Request, Response } from 'express';
import type { VercelRequest, VercelResponse } from '@vercel/node';

const dsn = process.env.SENTRY_DSN;

// With `dataCollection` set, the SDK starts from "collect everything": request
// and response bodies, cookies, headers (Authorization included), the query
// string and the local variables of stack frames. Those carry passwords, session
// tokens and recovery tokens, so everything is switched off explicitly: an error
// report only needs the message, the stack and the route tag.
export const sentryDataCollection: NonNullable<
  Sentry.NodeOptions['dataCollection']
> = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [],
  urlQueryParams: false,
  databaseQueryData: false,
  stackFrameVariables: false,
};

// Second line of defence next to sentryDataCollection: whatever an integration
// attaches, the request body and cookies never leave the server.
export function scrubRequestData<
  T extends { request?: { data?: unknown; cookies?: unknown } },
>(event: T): T {
  if (event.request) {
    delete event.request.data;
    delete event.request.cookies;
  }
  return event;
}

if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.VERCEL_ENV ?? 'development',
    dataCollection: sentryDataCollection,
    beforeSend: scrubRequestData,
    initialScope: { tags: { runtime: 'serverless' } },
  });
}

// For a failure the request goes on from: supabase-js returns errors instead of
// throwing them, so nobody would see them otherwise. The flush is awaited
// because a serverless function can be frozen once it has answered.
export async function reportError(
  error: unknown,
  context: string,
  extra?: Record<string, unknown>,
) {
  Sentry.captureException(error, { tags: { context }, extra });
  await Sentry.flush(2000);
}

type Handler = (
  req: VercelRequest,
  res: VercelResponse,
) => unknown | Promise<unknown>;

// The query string may hold personal data (a search by email): the route tag
// keeps the path only.
const pathOf = (url: string) => url.split('?')[0];

export function withSentry(handler: Handler) {
  return async (req: VercelRequest, res: VercelResponse) => {
    try {
      return await handler(req, res);
    } catch (err) {
      Sentry.captureException(err, {
        tags: { route: req.url ? pathOf(req.url) : 'unknown' },
      });
      await Sentry.flush(2000);
      if (!res.headersSent) {
        res
          .status(500)
          .json({ status: 'error', message: 'Internal server error' });
      }
    }
  };
}

// Errors of the body parser are the client's fault (a malformed body, an
// unsupported charset): they get a 4xx and are not reported to Sentry, which
// anybody could otherwise flood. An oversized body is mapped to the same 400:
// no new status code is introduced.
const BODY_PARSER_ERRORS: Record<string, { status: number; message: string }> =
  {
    'entity.parse.failed': {
      status: 400,
      message: 'Missing or invalid request body',
    },
    'entity.too.large': {
      status: 400,
      message: 'Missing or invalid request body',
    },
    'charset.unsupported': {
      status: 415,
      message: 'Content-Type must be application/json',
    },
    'encoding.unsupported': {
      status: 415,
      message: 'Content-Type must be application/json',
    },
  };

// A database error (PostgrestError) carries `details` and `hint`, which can
// echo the row that failed (e.g. "Failing row contains (...)"), that is the
// user's own data. Sentry gets the message, the code and the stack only.
function scrubDatabaseError(err: unknown): unknown {
  if (
    !(err instanceof Error) ||
    !('details' in err) ||
    !('hint' in err) ||
    !('code' in err)
  ) {
    return err;
  }
  const scrubbed = new Error(`${err.message} (code ${String(err.code)})`);
  scrubbed.name = err.name;
  scrubbed.stack = err.stack;
  return scrubbed;
}

function getBodyParserError(err: unknown) {
  if (typeof err !== 'object' || err === null || !('type' in err)) {
    return undefined;
  }
  return typeof err.type === 'string'
    ? BODY_PARSER_ERRORS[err.type]
    : undefined;
}

// Express counterpart of withSentry: Express 5 forwards the errors thrown by
// async handlers here. It must never throw itself, or Express would answer with
// its default handler (stack trace outside production).
// The 4 parameters are what makes Express treat it as an error handler.
export async function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const bodyParserError = getBodyParserError(err);
  if (bodyParserError && !res.headersSent) {
    return res
      .status(bodyParserError.status)
      .json({ message: bodyParserError.message });
  }

  const route = pathOf(req.originalUrl);
  Sentry.captureException(scrubDatabaseError(err), { tags: { route } });
  try {
    await Sentry.flush(2000);
  } catch {
    // Flushing is best effort: the response must be sent anyway.
  }

  if (res.headersSent) {
    return next(err);
  }
  return res
    .status(500)
    .json({ status: 'error', message: 'Internal server error' });
}
