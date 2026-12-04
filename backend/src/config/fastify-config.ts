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
 * Replace the default JSON parser with a lenient one that treats an empty body
 * as `{}` while still parsing a real body and rejecting malformed JSON with 400.
 */
export function registerEmptyBodyJsonParser(app: FastifyInstance): void {
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_request, body, done) => {
    // parseAs:'string' normally yields a string; String() also tolerates a Buffer.
    const raw = String(body);
    if (raw.length === 0) {
      done(null, {});
      return;
    }
    try {
      done(null, JSON.parse(raw));
    } catch (error) {
      const invalid = new Error(`Invalid JSON body: ${(error as Error).message}`) as Error & {
        statusCode: number;
        code: string;
      };
      invalid.statusCode = 400;
      invalid.code = 'FST_ERR_CTP_INVALID_JSON_BODY';
      done(invalid);
    }
  });
}
