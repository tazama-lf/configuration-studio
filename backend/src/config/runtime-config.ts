/**
 * Pure, side-effect-free helpers for bootstrap-time configuration.
 *
 * They live outside main.ts so they can be unit-tested: main.ts calls
 * bootstrap() at import time, which would start a real Nest application.
 */

/** Matches Fastify's (non-exported) TrustProxyFunction signature. */
type TrustProxyFunction = (address: string, hop: number) => boolean;

import { BlockList } from 'node:net';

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
 * - all digits    -> a trust function for that many hops, but ONLY for socket
 *                    peers inside `trustedHops` (e.g. the compose/private
 *                    networks). Fastify 5 no longer accepts a bare number — it
 *                    treats a number as "trust nothing" — so the hop count is
 *                    expressed as a trust function here.
 * - anything else -> the raw string (an IP, subnet, or comma-separated list)
 *
 * Express required a real boolean for the 'true'/'false' words (passing the
 * string made it throw), so those are mapped explicitly here too.
 *
 * SECURITY: a bare hop count trusts the nearest N proxies, but if we trusted
 * *every* socket peer then a client connecting directly to the backend could
 * send its own `X-Forwarded-For` and spoof `request.ip` (defeating per-IP rate
 * limiting). So the hop callback only honours the hop count for peers inside
 * `trustedHops`; any other direct peer is not trusted and its forwarding
 * headers are ignored. When `trustedHops` is empty, only the immediate socket
 * address is used (the safe Fastify numeric default).
 */
export const parseTrustProxy = (
  raw: string | undefined,
  trustedHops: readonly string[] = [],
): boolean | string | TrustProxyFunction | undefined => {
  if (raw === undefined || raw.trim().length === 0) return undefined;
  const value = raw.trim();
  const lower = value.toLowerCase();
  if (lower === 'true') return true;
  if (lower === 'false') return false;
  if (/^\d+$/.test(value)) {
    // A hop count only disables trust; it never trusts an arbitrary peer. The
    // trusted proxy address ranges (when configured via TRUSTED_PROXY) gate the
    // address check, so only hops from a configured proxy are trusted. With no
    // configured ranges the predicate trusts nothing (socket address only).
    const hopsAllowed = proxyHopPredicate(trustedHops);
    const hops = Number(value);
    const trustHop: TrustProxyFunction = (address, hop) => {
      if (!hopsAllowed(address)) return false; // not a configured proxy peer
      return hop < hops; // one of the trusted proxy hops
    };
    return trustHop;
  }
  return value;
};

/**
 * Build an address predicate from TRUSTED_PROXY addresses (IPs / CIDR / named
 * ranges like 'loopback'). Returns a function that is false for every address
 * when the list is empty, so a bare hop count never trusts an unconfigured
 * peer. Matching uses Node's built-in `net.BlockList` (no third-party dep);
 * invalid addresses never match.
 */
const proxyHopPredicate = (addresses: readonly string[]): ((address: string) => boolean) => {
  const entries = addresses.map((a) => a.trim()).filter((a) => a.length > 0);
  if (entries.length === 0) return () => false;
  const blockList = new BlockList();
  for (const entry of entries) {
    if (entry === 'loopback') {
      blockList.addSubnet('127.0.0.0', 8, 'ipv4');
      blockList.addSubnet('::1', 128, 'ipv6');
      continue;
    }
    const parsed = parseTrustedProxyEntry(entry);
    if (!parsed) {
      // Validate rather than silently mis-trust: an unknown name (e.g.
      // `uniquelocal`) or a bad prefix (e.g. `10.0.0.0/` -> `/0`) must not
      // expand into "trust every peer". Skip it with a warning. Do not log the
      // value itself (it comes from the environment — avoid clear-text logging
      // of env-derived data, per CodeQL), so the operator checks their config.
      console.warn('TRUSTED_PROXY: ignoring an unrecognized or invalid entry (expected an IP, IP/prefix, or "loopback").');
      continue;
    }
    if (parsed.prefix !== undefined) {
      blockList.addSubnet(parsed.address, parsed.prefix, parsed.family);
    } else {
      blockList.addAddress(parsed.address, parsed.family);
    }
  }
  return (address: string) => blockList.check(address, address.includes(':') ? 'ipv6' : 'ipv4');
};

/**
 * Parse one TRUSTED_PROXY entry into an address + optional prefix. Returns
 * undefined for anything that is not a valid IP or IP/prefix, so bad entries
 * are skipped instead of being coerced into an over-broad range.
 *
 * - `10.0.0.0/8`   -> IPv4 subnet (prefix 0-32)
 * - `10.0.0.5`     -> IPv4 host
 * - `::1/128`      -> IPv6 subnet (prefix 0-128)
 * - `uniquelocal`  -> undefined (named range not supported -> warned)
 * - `10.0.0.0/`    -> undefined (empty prefix, not coerced to /0)
 */
function parseTrustedProxyEntry(entry: string): { address: string; prefix?: number; family: 'ipv4' | 'ipv6' } | undefined {
  const slash = entry.indexOf('/');
  const address = slash === -1 ? entry : entry.slice(0, slash);
  const family: 'ipv4' | 'ipv6' = address.includes(':') ? 'ipv6' : 'ipv4';
  if (!isValidIp(address, family)) return undefined;
  if (slash === -1) return { address, family };
  const prefixStr = entry.slice(slash + 1);
  if (!/^\d+$/.test(prefixStr)) return undefined; // reject "", "x", etc. (never coerce to /0)
  const prefix = Number(prefixStr);
  const maxPrefix = family === 'ipv6' ? 128 : 32;
  if (prefix > maxPrefix) return undefined;
  return { address, prefix, family };
}

/** True when `address` is a syntactically valid IPv4 or IPv6 literal. */
function isValidIp(address: string, family: 'ipv4' | 'ipv6'): boolean {
  if (family === 'ipv4') {
    const parts = address.split('.');
    return parts.length === 4 && parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255);
  }
  // IPv6: a BlockList round-trip validates the structure.
  try {
    const probe = new BlockList();
    probe.addAddress(address, 'ipv6');
    return address.includes(':');
  } catch {
    return false;
  }
}
