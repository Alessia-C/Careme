import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getClientIp,
  getForwardedIp,
  logSecurityEvent,
  truncateIp,
} from './security-events.js';
import { makeReq } from './test-helpers.js';

const { createAdminClient, insertEvent, reportError } = vi.hoisted(() => ({
  createAdminClient: vi.fn(),
  insertEvent: vi.fn(),
  reportError: vi.fn(),
}));

vi.mock('./supabase.js', () => ({ createAdminClient }));
vi.mock('./sentry.js', () => ({ reportError }));

beforeEach(() => {
  vi.clearAllMocks();
  createAdminClient.mockReturnValue({ logSecurityEvent: insertEvent });
  insertEvent.mockResolvedValue({ error: null });
});

describe('truncateIp', () => {
  it.each([
    ['203.0.113.77', '203.0.113.0'],
    ['10.1.2.3', '10.1.2.0'],
    ['2001:db8:abcd:12:1:2:3:4', '2001:db8:abcd::'],
    ['2001:0db8:00ab::1', '2001:db8:ab::'],
    ['::1', '0:0:0::'],
    ['2001:db8::', '2001:db8:0::'],
    ['FE80::1%eth0', 'fe80:0:0::'],
  ])('should truncate %s to %s', (ip, expected) => {
    expect(truncateIp(ip)).toBe(expected);
  });

  // The dotted tail takes the place of two groups, which must not shift the
  // groups that are kept.
  it.each([
    ['::1.2.3.4', '0:0:0::'],
    ['64:ff9b::1.2.3.4', '64:ff9b:0::'],
    ['2001:db8:abcd:12:1:2:1.2.3.4', '2001:db8:abcd::'],
  ])(
    'should truncate %s, which ends in an IPv4 address, to %s',
    (ip, expected) => {
      expect(truncateIp(ip)).toBe(expected);
    },
  );

  // An IPv4 address that arrives in the IPv6 form is an IPv4 address.
  it('should truncate an IPv4-mapped IPv6 address as IPv4', () => {
    expect(truncateIp('::ffff:203.0.113.77')).toBe('203.0.113.0');
  });

  it.each([
    ['an empty string', ''],
    ['text', 'not-an-ip'],
    ['an IPv4 with a missing octet', '1.2.3'],
    ['an IPv4 out of range', '300.1.1.1'],
    ['a list', '203.0.113.1, 203.0.113.2'],
    ['a script', '<script>alert(1)</script>'],
  ])('should return null for %s', (_reason, ip) => {
    expect(truncateIp(ip)).toBeNull();
  });
});

describe('getForwardedIp', () => {
  it('should read x-vercel-forwarded-for without truncating it', () => {
    const req = makeReq(
      'POST',
      {},
      { 'x-vercel-forwarded-for': ' 203.0.113.77 ' },
    );

    expect(getForwardedIp(req)).toBe('203.0.113.77');
  });

  it('should accept an IPv6 address', () => {
    const req = makeReq(
      'POST',
      {},
      { 'x-vercel-forwarded-for': '2001:db8::1' },
    );

    expect(getForwardedIp(req)).toBe('2001:db8::1');
  });

  it('should not read x-forwarded-for or x-real-ip', () => {
    const req = makeReq(
      'POST',
      {},
      { 'x-forwarded-for': '203.0.113.1', 'x-real-ip': '203.0.113.2' },
    );

    expect(getForwardedIp(req)).toBeNull();
  });

  it.each(['abc', '', '203.0.113.1, 203.0.113.2', '1.2.3'])(
    'should return null for %j, which is not a single address',
    (value) => {
      const req = makeReq('POST', {}, { 'x-vercel-forwarded-for': value });

      expect(getForwardedIp(req)).toBeNull();
    },
  );

  it('should return null without the header', () => {
    expect(getForwardedIp(makeReq('POST', {}))).toBeNull();
  });
});

describe('getClientIp', () => {
  it('should read the address that Vercel sets, truncated', () => {
    const req = makeReq('POST', {}, { 'x-real-ip': '203.0.113.77' });

    expect(getClientIp(req)).toBe('203.0.113.0');
  });

  it('should return null when the header is missing', () => {
    expect(getClientIp(makeReq('POST', {}))).toBeNull();
  });

  it('should return null when the header is not an address', () => {
    expect(getClientIp(makeReq('POST', {}, { 'x-real-ip': 'abc' }))).toBeNull();
  });
});

describe('logSecurityEvent', () => {
  const req = makeReq('POST', {}, { 'x-real-ip': '203.0.113.77' });

  it('should write the type, the user and the truncated address', async () => {
    await logSecurityEvent(req, 'password_changed', 'user-1');

    expect(insertEvent).toHaveBeenCalledWith({
      eventType: 'password_changed',
      userId: 'user-1',
      ip: '203.0.113.0',
    });
  });

  it('should write a null user when none is known', async () => {
    await logSecurityEvent(req, 'login_failed');

    expect(insertEvent).toHaveBeenCalledWith({
      eventType: 'login_failed',
      userId: null,
      ip: '203.0.113.0',
    });
  });

  // The body of the request (email, password) must never reach the log.
  it('should send nothing but the three columns', async () => {
    const withBody = makeReq(
      'POST',
      { email: 'jane@example.com', password: 'Secret123!' },
      { 'x-real-ip': '203.0.113.77', cookie: 'sb-access-token=jwt' },
    );

    await logSecurityEvent(withBody, 'login_failed');

    expect(Object.keys(insertEvent.mock.calls[0][0])).toEqual([
      'eventType',
      'userId',
      'ip',
    ]);
    expect(JSON.stringify(insertEvent.mock.calls)).not.toMatch(
      /jane|Secret123|jwt/,
    );
  });

  it('should not report anything when the insert works', async () => {
    await logSecurityEvent(req, 'login_failed');

    expect(reportError).not.toHaveBeenCalled();
  });

  it('should report a refused insert and not throw', async () => {
    insertEvent.mockResolvedValue({
      error: { message: 'permission denied', code: '42501', details: 'row' },
    });

    await expect(
      logSecurityEvent(req, 'login_failed'),
    ).resolves.toBeUndefined();

    expect(reportError).toHaveBeenCalledOnce();
    const [error, context] = reportError.mock.calls[0];
    expect(context).toBe('security-event');
    // The details of a database error can echo the row: only the message and
    // the code are reported.
    expect(error).toBeInstanceOf(Error);
    expect(error.message).toBe('permission denied (code 42501)');
  });

  it('should report an insert that throws and not throw', async () => {
    insertEvent.mockRejectedValue(new Error('network down'));

    await expect(
      logSecurityEvent(req, 'login_failed'),
    ).resolves.toBeUndefined();

    expect(reportError).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'network down' }),
      'security-event',
    );
  });

  it('should report a missing service key and not throw', async () => {
    createAdminClient.mockImplementation(() => {
      throw new Error('Missing Supabase environment variables');
    });

    await expect(
      logSecurityEvent(req, 'login_failed'),
    ).resolves.toBeUndefined();

    expect(reportError).toHaveBeenCalledOnce();
  });

  // account_deleted_by_user is written by delete_own_account(), so the API must
  // not be able to write it. The guarantee is the type: this test fails to
  // compile (npm run build) if the call below ever becomes valid.
  it('should not accept the event that the database writes itself', () => {
    const write = () =>
      // @ts-expect-error not an ApiSecurityEventType
      logSecurityEvent(req, 'account_deleted_by_user');

    expect(write).toBeTypeOf('function');
  });
});
