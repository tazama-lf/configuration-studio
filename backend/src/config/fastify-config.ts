import type { FastifyInstance } from 'fastify';

/** Fastify caps route params at 100 chars by default; config ids can be longer. */
export const MAX_PARAM_LENGTH = 1000;

/**
 * Fastify rejects a request that declares `Content-Type: application/json` but
 * has a zero-length body (`FST_ERR_CTP_EMPTY_JSON_BODY`) inside its JSON body
 * parser — before routing or guards run. A body-less DELETE that still carries
 * the JSON content type therefore fails with 400, which broke delete on every
 * config page.
 *
 * Replace the default JSON parser with one that treats an empty body as `{}`
 * but otherwise DELEGATES to Fastify's default parser, so its JSON hardening is
 * preserved (`__proto__`/`constructor` poisoning protection, prototypeless
 * parsing, malformed-JSON 400). Re-implementing the parse with `JSON.parse`
 * would silently drop that protection.
 */
export function registerEmptyBodyJsonParser(app: FastifyInstance): void {
  // 'error'/'error' == Fastify's default: reject (not strip) proto/constructor
  // poisoning payloads.
  const parseJson = app.getDefaultJsonParser('error', 'error');
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (request, body, done) => {
    // parseAs:'string' yields a string; String() also tolerates a Buffer.
    const raw = String(body);
    if (raw.length === 0) {
      done(null, {});
      return;
    }
    // Delegate to Fastify's parser so poisoning protection and the malformed
    // JSON -> 400 behaviour are inherited. It reports via `done`, so the
    // (possibly thenable) return value needs no await.
    void parseJson(request, raw, done);
  });
}
