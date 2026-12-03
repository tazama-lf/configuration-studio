/**
 * Pure, side-effect-free helpers for bootstrap-time configuration.
 *
 * They live outside main.ts so they can be unit-tested: main.ts calls
 * bootstrap() at import time, which would start a real Nest application.
 */

/** Matches Fastify's (non-exported) TrustProxyFunction signature. */
type TrustProxyFunction = (address: string, hop: number) => boolean;

/** Development frontend origin used when CORS_ORIGINS is not configured. */
export const DEFAULT_DEV_ORIGIN = 'http://localhost:5176';

/**
 * Parse the comma-separated CORS_ORIGINS value into a list of allowed origins.
 *
 * - unset  -> the dev frontend origin only (fail-safe for local development)
 * - set    -> exactly the listed (trimmed, non-empty) origins
 * - empty  -> no origins allowed (fail closed, not fail open)
 *
 * Trailing slashes are stripped: a browser's Origin header never has one
 * (`http://app.example`), so `http://app.example/` would otherwise never
 * match and the app would silently reject its own frontend.
 */
export const parseCorsOrigins = (raw: string | undefined): string[] =>
  (raw ?? DEFAULT_DEV_ORIGIN)
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter((origin) => origin.length > 0);

/**
 * Whether the given NODE_ENV counts as production. Both `production` and the
 * `prod` shorthand are treated as production; an unset value defaults to
 * `development`.
 */
export const isProductionEnv = (env: string | undefined): boolean => {
  const nodeEnv = env ?? 'development';
  return nodeEnv === 'production' || nodeEnv === 'prod';
};

/**
 * Parse the TRUST_PROXY value into the shape Fastify's `trustProxy` option
 * expects (it is read once at adapter construction, so it must be resolved
 * before the app is created):
 *
 * - unset / blank -> undefined (disabled)
 * - 'true'/'false' (any case) -> boolean
 * - all digits    -> a trust function for that many hops (Fastify 5 no longer
 *                    accepts a bare number — it treats a number as
 *                    "trust nothing" — so the hop count is expressed as a
 *                    trust function, matching Express's hop-count semantics)
 * - anything else -> the raw string (an IP, subnet, or comma-separated list)
 *
 * Express required a real boolean for the 'true'/'false' words (passing the
 * string made it throw), so those are mapped explicitly here too.
 */
export const parseTrustProxy = (raw: string | undefined): boolean | string | TrustProxyFunction | undefined => {
  if (raw === undefined || raw.trim().length === 0) return undefined;
  const value = raw.trim();
  const lower = value.toLowerCase();
  if (lower === 'true') return true;
  if (lower === 'false') return false;
  if (/^\d+$/.test(value)) {
    const hops = Number(value);
    // Trust the nearest `hops` proxies: hop 0 is the immediate peer, hop 1 the
    // one behind it, and so on.
    const trustHop: TrustProxyFunction = (_address, hop) => hop < hops;
    return trustHop;
  }
  return value;
};
