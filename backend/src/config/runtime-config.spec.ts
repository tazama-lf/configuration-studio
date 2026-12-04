import { DEFAULT_DEV_ORIGIN, isProductionEnv, parseCorsOrigins, parseTrustProxy } from './runtime-config';

describe('parseCorsOrigins', () => {
  it('exposes the default dev origin constant', () => {
    expect(DEFAULT_DEV_ORIGIN).toBe('http://localhost:5176');
  });

  it('falls back to the dev frontend origin when unset', () => {
    expect(parseCorsOrigins(undefined)).toEqual([DEFAULT_DEV_ORIGIN]);
  });

  it('allows no origins when set to an empty string (fail closed)', () => {
    expect(parseCorsOrigins('')).toEqual([]);
  });

  it('allows no origins when set to only whitespace/commas', () => {
    expect(parseCorsOrigins('  , , ')).toEqual([]);
  });

  it('parses a single configured origin', () => {
    expect(parseCorsOrigins('https://studio.example.com')).toEqual(['https://studio.example.com']);
  });

  it('trims and drops empty entries from a comma-separated list', () => {
    expect(parseCorsOrigins('https://a.example.com, https://b.example.com , ')).toEqual(['https://a.example.com', 'https://b.example.com']);
  });

  it('strips trailing slashes so they match the browser Origin header', () => {
    expect(parseCorsOrigins('http://app.example/')).toEqual(['http://app.example']);
    expect(parseCorsOrigins('http://app.example///')).toEqual(['http://app.example']);
    expect(parseCorsOrigins('http://a.example/, http://b.example/')).toEqual(['http://a.example', 'http://b.example']);
  });
});

describe('isProductionEnv', () => {
  it('treats "production" as production', () => {
    expect(isProductionEnv('production')).toBe(true);
  });

  it('treats the "prod" shorthand as production', () => {
    expect(isProductionEnv('prod')).toBe(true);
  });

  it('treats "development", "dev", "test" as non-production', () => {
    expect(isProductionEnv('development')).toBe(false);
    expect(isProductionEnv('dev')).toBe(false);
    expect(isProductionEnv('test')).toBe(false);
  });

  it('defaults an unset NODE_ENV to non-production', () => {
    expect(isProductionEnv(undefined)).toBe(false);
  });
});

describe('parseTrustProxy', () => {
  it('is disabled when unset or blank', () => {
    expect(parseTrustProxy(undefined)).toBeUndefined();
    expect(parseTrustProxy('')).toBeUndefined();
    expect(parseTrustProxy('   ')).toBeUndefined();
  });

  it('maps the boolean words (any case) to real booleans', () => {
    expect(parseTrustProxy('true')).toBe(true);
    expect(parseTrustProxy('TRUE')).toBe(true);
    expect(parseTrustProxy('false')).toBe(false);
    expect(parseTrustProxy('False')).toBe(false);
  });

  it('maps an all-digits value to a hop-count trust function that only trusts configured proxy peers', () => {
    const trust = parseTrustProxy('1', ['10.0.0.0/8']);
    expect(typeof trust).toBe('function');
    const fn = trust as (address: string, hop: number) => boolean;
    // Configured proxy peer, one hop: trust immediate peer (hop 0), not further.
    expect(fn('10.0.0.1', 0)).toBe(true);
    expect(fn('10.0.0.2', 1)).toBe(false);
  });

  it('does NOT trust a direct peer outside TRUSTED_PROXY even for a hop count', () => {
    // The security regression guard: a client connecting directly (e.g.
    // 203.0.113.5) must not be trusted to set X-Forwarded-For.
    const fn = parseTrustProxy('1', ['10.0.0.0/8']) as (address: string, hop: number) => boolean;
    expect(fn('203.0.113.5', 0)).toBe(false);
    expect(fn('127.0.0.1', 0)).toBe(false);
  });

  it('trusts nothing for a hop count when no TRUSTED_PROXY addresses are configured', () => {
    const fn = parseTrustProxy('2') as (address: string, hop: number) => boolean;
    expect(fn('10.0.0.1', 0)).toBe(false);
    expect(fn('10.0.0.1', 1)).toBe(false);
  });

  it('honours hop counts for configured IPv4 and IPv6 proxy ranges', () => {
    const fn = parseTrustProxy('2', ['10.0.0.0/8', '::1/128']) as (address: string, hop: number) => boolean;
    expect(fn('10.1.2.3', 1)).toBe(true);
    expect(fn('::1', 0)).toBe(true);
    expect(fn('192.168.1.1', 0)).toBe(false);
  });

  it('accepts a bare IP in TRUSTED_PROXY as a single-host range', () => {
    const fn = parseTrustProxy('1', ['172.16.5.4']) as (address: string, hop: number) => boolean;
    expect(fn('172.16.5.4', 0)).toBe(true);
    expect(fn('172.16.5.5', 0)).toBe(false);
  });

  it('expands the named loopback range to IPv4 and IPv6 loopback', () => {
    const fn = parseTrustProxy('1', ['loopback']) as (address: string, hop: number) => boolean;
    expect(fn('127.0.0.1', 0)).toBe(true);
    expect(fn('::1', 0)).toBe(true);
    expect(fn('10.0.0.1', 0)).toBe(false);
  });

  it('treats an unparseable client address as untrusted', () => {
    const fn = parseTrustProxy('1', ['10.0.0.0/8']) as (address: string, hop: number) => boolean;
    expect(fn('not-an-ip', 0)).toBe(false);
  });

  it('ignores an unknown named range (e.g. uniquelocal) instead of trusting it', () => {
    const fn = parseTrustProxy('1', ['uniquelocal']) as (address: string, hop: number) => boolean;
    // Unknown name is skipped -> nothing trusted, so a direct peer cannot spoof.
    expect(fn('10.0.0.1', 0)).toBe(false);
    expect(fn('203.0.113.5', 0)).toBe(false);
  });

  it('rejects a malformed prefix (10.0.0.0/) rather than coercing it to /0', () => {
    // A bare "/" must not become /0 (which would trust every IPv4 peer).
    const fn = parseTrustProxy('1', ['10.0.0.0/']) as (address: string, hop: number) => boolean;
    expect(fn('10.0.0.1', 0)).toBe(false);
    expect(fn('203.0.113.5', 0)).toBe(false);
  });

  it('rejects an out-of-range prefix (10.0.0.0/99) for IPv4', () => {
    const fn = parseTrustProxy('1', ['10.0.0.0/99']) as (address: string, hop: number) => boolean;
    expect(fn('10.0.0.1', 0)).toBe(false);
  });

  it('skips a leading-zero IPv4 entry instead of throwing at startup', () => {
    // BlockList.addAddress() rejects non-canonical forms like 010.0.0.1; the
    // validator must filter them out (not crash createApp) and keep valid ones.
    expect(() => parseTrustProxy('1', ['010.0.0.1', '10.0.0.0/8'])).not.toThrow();
    const fn = parseTrustProxy('1', ['010.0.0.1', '10.0.0.0/8']) as (address: string, hop: number) => boolean;
    expect(fn('10.1.2.3', 0)).toBe(true); // valid entry retained
    expect(fn('010.0.0.1', 0)).toBe(false); // invalid entry ignored
  });

  it('ignores an invalid IPv6 entry (malformed group)', () => {
    const fn = parseTrustProxy('1', ['::gg']) as (address: string, hop: number) => boolean;
    expect(fn('::1', 0)).toBe(false);
  });

  it('still trusts the valid entries when an invalid one is mixed in', () => {
    const fn = parseTrustProxy('1', ['uniquelocal', '10.0.0.0/8']) as (address: string, hop: number) => boolean;
    expect(fn('10.1.2.3', 0)).toBe(true);
    expect(fn('192.168.1.1', 0)).toBe(false);
  });

  it('passes through IP/subnet/list values as the raw trimmed string', () => {
    expect(parseTrustProxy('127.0.0.1')).toBe('127.0.0.1');
    expect(parseTrustProxy(' 10.0.0.0/8 ')).toBe('10.0.0.0/8');
    expect(parseTrustProxy('loopback,10.0.0.0/8')).toBe('loopback,10.0.0.0/8');
  });
});
