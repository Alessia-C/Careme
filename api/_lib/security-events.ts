import { isIP } from 'node:net';
import type { Request } from 'express';
import type { ApiSecurityEventType } from '../../shared/security-events.js';
import { reportError } from './sentry.js';
import { createAdminClient } from './supabase.js';

const IPV4_MAPPED = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i;

function truncateIpv4(ip: string): string {
  const [first, second, third] = ip.split('.');
  return `${first}.${second}.${third}.0`;
}

// Keeps the first three groups (48 bits) of an IPv6 address.
function truncateIpv6(ip: string): string {
  const [head = '', tail = ''] = ip.split('::');
  const headGroups = head === '' ? [] : head.split(':');
  const tailGroups = tail === '' ? [] : tail.split(':');
  const missing = ip.includes('::')
    ? Array<string>(8 - headGroups.length - tailGroups.length).fill('0')
    : [];
  const [first, second, third] = [...headGroups, ...missing, ...tailGroups].map(
    (group) => parseInt(group, 16).toString(16),
  );
  return `${first}:${second}:${third}::`;
}

// The log keeps the network, not the device: /24 for IPv4 and /48 for IPv6.
// Anything that is not a single address gives null, so a header that a client
// can fill with free text never reaches the table.
export function truncateIp(value: string): string | null {
  // A zone id ("fe80::1%eth0") is local to the host, not part of the address.
  const ip = value.split('%')[0];
  const mapped = IPV4_MAPPED.exec(ip);
  if (mapped && isIP(mapped[1]) === 4) {
    return truncateIpv4(mapped[1]);
  }
  switch (isIP(ip)) {
    case 4:
      return truncateIpv4(ip);
    case 6:
      return truncateIpv6(ip);
    default:
      return null;
  }
}

// On Vercel x-real-ip is set by the platform to the address of the client, and
// whatever the client sent under that name is replaced. Elsewhere (vercel dev,
// tests) the header can be forged, which is acceptable for a log that no
// decision depends on.
export function getClientIp(req: Request): string | null {
  const header = req.headers['x-real-ip'];
  return typeof header === 'string' ? truncateIp(header.trim()) : null;
}

// The address Supabase Auth must see as the caller, for its per-IP rate limits.
// Not truncated, unlike the one in the log. x-vercel-forwarded-for is set by
// Vercel from the connection, while x-forwarded-for can carry what the client
// sent. Anything that is not a single address gives null, so free text from a
// forged header (vercel dev, tests) is never forwarded.
export function getForwardedIp(req: Request): string | null {
  const header = req.headers['x-vercel-forwarded-for'];
  if (typeof header !== 'string') {
    return null;
  }
  const ip = header.trim();
  return isIP(ip) === 0 ? null : ip;
}

// Never throws and never changes what the caller answers: a failure of the log
// is reported to Sentry and the request goes on. The insert is awaited because
// a serverless function can be frozen once it has answered.
export async function logSecurityEvent(
  req: Request,
  eventType: ApiSecurityEventType,
  userId?: string,
): Promise<void> {
  let failure: unknown;
  try {
    const { error } = await createAdminClient().logSecurityEvent({
      eventType,
      userId: userId ?? null,
      ip: getClientIp(req),
    });
    // The details of a database error can echo the row, so only the message and
    // the code are reported.
    if (error) {
      failure = new Error(`${error.message} (code ${error.code})`);
    }
  } catch (error) {
    failure = error;
  }
  if (failure) {
    await reportError(failure, 'security-event');
  }
}
