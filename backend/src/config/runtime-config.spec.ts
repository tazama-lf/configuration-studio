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

  it('maps an all-digits value to a hop-count trust function', () => {
    const trust = parseTrustProxy('1');
    expect(typeof trust).toBe('function');
    const fn = trust as (address: string, hop: number) => boolean;
    // One hop: trust the immediate peer (hop 0) but nothing further.
    expect(fn('10.0.0.1', 0)).toBe(true);
    expect(fn('10.0.0.2', 1)).toBe(false);

    const two = parseTrustProxy('2') as (address: string, hop: number) => boolean;
    expect(two('10.0.0.1', 1)).toBe(true);
    expect(two('10.0.0.2', 2)).toBe(false);
  });

  it('passes through IP/subnet/list values as the raw trimmed string', () => {
    expect(parseTrustProxy('127.0.0.1')).toBe('127.0.0.1');
    expect(parseTrustProxy(' 10.0.0.0/8 ')).toBe('10.0.0.0/8');
    expect(parseTrustProxy('loopback,10.0.0.0/8')).toBe('loopback,10.0.0.0/8');
  });
});
