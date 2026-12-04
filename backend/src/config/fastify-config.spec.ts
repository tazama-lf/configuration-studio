import Fastify, { FastifyInstance } from 'fastify';
import { registerEmptyBodyJsonParser, MAX_PARAM_LENGTH } from './fastify-config';

describe('registerEmptyBodyJsonParser', () => {
  let app: FastifyInstance;

  beforeEach(async () => {
    // Mirror the production adapter options (body parser + raised param length).
    app = Fastify({ routerOptions: { maxParamLength: MAX_PARAM_LENGTH } });
    registerEmptyBodyJsonParser(app);
    // Echo the parsed body so we can assert what the parser produced.
    app.post('/echo', (request) => ({ body: request.body }));
    app.delete('/gone/:id/:cfg', () => ({ ok: true }));
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  it('accepts a body-less DELETE that declares application/json (no 400)', async () => {
    const res = await app.inject({
      method: 'DELETE',
      url: '/gone/a/1',
      headers: { 'content-type': 'application/json' },
    });
    expect(res.statusCode).toBe(200);
  });

  it('accepts a route param longer than the Fastify default 100 (no 414)', async () => {
    const res = await app.inject({
      method: 'DELETE',
      url: `/gone/${'a'.repeat(200)}/1`,
      headers: { 'content-type': 'application/json' },
    });
    expect(res.statusCode).toBe(200);
  });

  it('parses a real JSON body', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/echo',
      headers: { 'content-type': 'application/json' },
      payload: '{"name":"x","n":2}',
    });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ body: { name: 'x', n: 2 } });
  });

  it('treats an empty body as {} so property access is safe', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/echo',
      headers: { 'content-type': 'application/json' },
      payload: '',
    });
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ body: {} });
  });

  it('rejects malformed JSON with a 400', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/echo',
      headers: { 'content-type': 'application/json' },
      payload: '{not valid',
    });
    expect(res.statusCode).toBe(400);
  });

  it('rejects a __proto__ poisoning payload and does not pollute Object.prototype', async () => {
    // Raw string (not JSON.stringify) so __proto__ survives as an own key over
    // the wire. Delegating to Fastify's default parser must reject it.
    const res = await app.inject({
      method: 'POST',
      url: '/echo',
      headers: { 'content-type': 'application/json' },
      payload: '{"__proto__":{"polluted":true}}',
    });
    expect(res.statusCode).toBe(400);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('rejects a constructor.prototype poisoning payload', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/echo',
      headers: { 'content-type': 'application/json' },
      payload: '{"constructor":{"prototype":{"polluted2":true}}}',
    });
    expect(res.statusCode).toBe(400);
    expect(({} as Record<string, unknown>).polluted2).toBeUndefined();
  });
});
