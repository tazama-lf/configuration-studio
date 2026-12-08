import { HttpException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigProxyService, type ConfigTable } from './config-proxy.service';
import { AdminServiceClient } from '../services/admin-service-client.service';

describe('ConfigProxyService', () => {
  let service: ConfigProxyService;
  let adminServiceClient: AdminServiceClient;

  const mockAdminServiceClient = {
    executeHttpRequest: jest.fn(),
  };

  beforeEach(() => {
    service = new ConfigProxyService(mockAdminServiceClient as unknown as AdminServiceClient);
    jest.clearAllMocks();
  });

  describe('list', () => {
    it('should call executeHttpRequest with GET and correct path', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({ data: [] });

      await service.list('network_map', 'token', { limit: '10', offset: '0' }, 'tenant-1');

      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalledWith(
        'GET',
        '/v1/admin/configuration/network_map?limit=10&offset=0',
        'token',
        'tenant-1',
      );
    });

    it('should pass tenantId to executeHttpRequest', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({ data: [] });

      await service.list('rule', 'token', {}, 'tenant-abc');

      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalledWith('GET', '/v1/admin/configuration/rule', 'token', 'tenant-abc');
    });

    it('should pass undefined tenantId when not provided', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({ data: [] });

      await service.list('rule', 'token', {});

      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalledWith('GET', '/v1/admin/configuration/rule', 'token', undefined);
    });

    it('should build query string with sort and order', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({ data: [] });

      await service.list('rule', 'token', { limit: '20', offset: '0', sort: 'id', order: 'ASC' });

      const call = mockAdminServiceClient.executeHttpRequest.mock.calls[0];
      expect(call[0]).toBe('GET');
      expect(call[1]).toContain('limit=20');
      expect(call[1]).toContain('sort=id');
      expect(call[1]).toContain('order=ASC');
    });

    it('should return empty query string when no query params', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({ data: [] });

      await service.list('typology', 'token', {});

      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalledWith('GET', '/v1/admin/configuration/typology', 'token', undefined);
    });

    it('should skip undefined and empty values in query string', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({ data: [] });

      await service.list('rule', 'token', { limit: '10', offset: undefined, sort: '', order: 'DESC' });

      const call = mockAdminServiceClient.executeHttpRequest.mock.calls[0];
      expect(call[1]).toContain('limit=10');
      expect(call[1]).toContain('order=DESC');
      expect(call[1]).not.toContain('offset');
      expect(call[1]).not.toContain('sort');
    });
  });

  describe('getById', () => {
    it('should call executeHttpRequest with GET and correct path including id and cfg', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({ id: 'test' });

      await service.getById('rule', 'rule-1', '1.0.0', 'token', 'tenant-1');

      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalledWith(
        'GET',
        '/v1/admin/configuration/rule/rule-1/1.0.0',
        'token',
        'tenant-1',
      );
    });

    it('should use single-key path for network_map (no id segment)', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});

      await service.getById('network_map', 'ignored-id', '1.0.0', 'token', 'tenant-1');

      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalledWith(
        'GET',
        '/v1/admin/configuration/network_map/1.0.0',
        'token',
        'tenant-1',
      );
    });

    it('should pass undefined tenantId when not provided', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});

      await service.getById('rule', 'rule-1', '1.0.0', 'token');

      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalledWith(
        'GET',
        '/v1/admin/configuration/rule/rule-1/1.0.0',
        'token',
        undefined,
      );
    });

    it('should URL-encode special characters in id and cfg', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});

      await service.getById('typology', 'id with spaces', 'cfg/special', 'token');

      const call = mockAdminServiceClient.executeHttpRequest.mock.calls[0];
      expect(call[1]).toContain(encodeURIComponent('id with spaces'));
      expect(call[1]).toContain(encodeURIComponent('cfg/special'));
    });
  });

  describe('create', () => {
    it('should call executeHttpRequest with POST and body', async () => {
      const body = { name: 'test', cfg: '1.0.0' };
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({ created: true });

      await service.create('network_map', body, 'token', 'tenant-1');

      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalledWith(
        'POST',
        '/v1/admin/configuration/network_map',
        'token',
        'tenant-1',
        body,
      );
    });

    it('should pass undefined tenantId when not provided', async () => {
      const body = { name: 'test' };
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});

      await service.create('network_map', body, 'token');

      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalledWith(
        'POST',
        '/v1/admin/configuration/network_map',
        'token',
        undefined,
        body,
      );
    });

    it('should inject timestamps on create and preserve tenantId field', async () => {
      const body: Record<string, unknown> = { name: 'test' };
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});

      await service.create('network_map', body, 'token', 'tenant-1');

      const call = mockAdminServiceClient.executeHttpRequest.mock.calls[0];
      const sentBody = call[4] as Record<string, unknown>;
      expect(sentBody).toHaveProperty('creDtTm');
      expect(sentBody).not.toHaveProperty('updDtTm');
      expect(sentBody).toHaveProperty('tenantId', 'tenant-1');
    });

    it('should return non-object body unchanged on create', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});

      await service.create('network_map', 'string-body' as unknown as Record<string, unknown>, 'token');

      const call = mockAdminServiceClient.executeHttpRequest.mock.calls[0];
      expect(call[4]).toBe('string-body');
    });
  });

  describe('update', () => {
    /** The outgoing PUT call, skipping the GET used to preserve creDtTm. */
    const putCall = (): unknown[] | undefined => mockAdminServiceClient.executeHttpRequest.mock.calls.find((c) => c[0] === 'PUT');

    const sentBody = (): Record<string, unknown> => putCall()?.[4] as Record<string, unknown>;

    it('should call executeHttpRequest with PUT, path, and body', async () => {
      const body = { name: 'updated', creDtTm: '2020-01-01T00:00:00.000Z' };
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({ updated: true });

      await service.update('rule', 'rule-1', '1.0.0', body, 'token', 'tenant-1');

      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalledWith(
        'PUT',
        '/v1/admin/configuration/rule/rule-1/1.0.0',
        'token',
        'tenant-1',
        body,
      );
    });

    it('should use single-key path for network_map update (no id segment)', async () => {
      const body = { name: 'updated-nm', creDtTm: '2020-01-01T00:00:00.000Z' };
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});

      await service.update('network_map', 'ignored-id', '2.0.0', body, 'token', 'tenant-1');

      const call = putCall();
      expect(call?.[0]).toBe('PUT');
      expect(call?.[1]).toBe('/v1/admin/configuration/network_map/2.0.0');
      expect(call?.[2]).toBe('token');
      expect(call?.[3]).toBe('tenant-1');
    });

    it('should pass undefined tenantId when not provided', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});

      await service.update('rule', 'rule-1', '1.0.0', { creDtTm: '2020-01-01T00:00:00.000Z' }, 'token');

      const call = putCall();
      expect(call?.[0]).toBe('PUT');
      expect(call?.[1]).toBe('/v1/admin/configuration/rule/rule-1/1.0.0');
      expect(call?.[2]).toBe('token');
      expect(call?.[3]).toBeUndefined();
      expect(call?.[4]).toHaveProperty('tenantId', undefined);
    });

    it('should URL-encode id and cfg in update path', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});

      await service.update('typology', 'id#1', 'cfg@2', { creDtTm: '2020-01-01T00:00:00.000Z' }, 'token');

      const call = putCall();
      expect(call?.[1]).toContain(encodeURIComponent('id#1'));
      expect(call?.[1]).toContain(encodeURIComponent('cfg@2'));
    });

    it('should drop a caller-supplied creDtTm the store cannot confirm (and not send updDtTm)', async () => {
      // Issue #42: creDtTm always comes from the stored record. Here the
      // store returns no creDtTm, so the supplied value must be dropped.
      const body: Record<string, unknown> = { name: 'original', creDtTm: '2020-01-01T00:00:00.000Z' };
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});

      await service.update('rule', 'rule-1', '1.0.0', body, 'token', 'tenant-1');

      expect(sentBody()).not.toHaveProperty('updDtTm');
      expect(sentBody()).not.toHaveProperty('creDtTm');
      expect(sentBody()).toHaveProperty('tenantId', 'tenant-1');
    });

    it('should return non-object bodies unchanged for injectTimestamps', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});

      await service.update('rule', 'rule-1', '1.0.0', 'a-string-body' as unknown as Record<string, unknown>, 'token');

      const call = putCall();
      expect(call?.[4]).toBe('a-string-body');
    });

    it('should not send updDtTm on update when creDtTm is missing', async () => {
      const body: Record<string, unknown> = { name: 'updated' };
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});

      await service.update('rule', 'rule-1', '1.0.0', body, 'token');

      expect(sentBody()).not.toHaveProperty('updDtTm');
      expect(sentBody()).not.toHaveProperty('creDtTm');
    });

    it('does not send updDtTm on a network_map update (admin-service stamps it)', async () => {
      mockAdminServiceClient.executeHttpRequest.mockImplementation((method: string) =>
        method === 'GET' ? Promise.resolve({ cfg: '2.0.0', creDtTm: 'stored' }) : Promise.resolve({}),
      );

      await service.update('network_map', 'ignored-id', '2.0.0', { messages: [] }, 'token', 'tenant-1');

      expect(sentBody()).not.toHaveProperty('updDtTm');
      expect(sentBody().creDtTm).toBe('stored');
    });

    it('does not send updDtTm on a typology update (admin-service stamps it)', async () => {
      mockAdminServiceClient.executeHttpRequest.mockImplementation((method: string) =>
        method === 'GET' ? Promise.resolve({ id: 't1', creDtTm: 'stored' }) : Promise.resolve({}),
      );

      await service.update('typology', 't1', '1.0.0', { rules: [], expression: [], workflow: {} }, 'token', 'tenant-1');

      expect(sentBody()).not.toHaveProperty('updDtTm');
    });

    it('should use single-key path for network_map update (no id segment)', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});

      await service.update('network_map', 'ignored-id', '2.0.0', { name: 'nm' }, 'token', 'tenant-1');

      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalledWith(
        'PUT',
        '/v1/admin/configuration/network_map/2.0.0',
        'token',
        'tenant-1',
        expect.objectContaining({ name: 'nm' }),
      );
    });

    it('should replace a caller-supplied creDtTm with the stored record value', async () => {
      // Issue #42: creDtTm is audit data — a client must never be able to
      // rewrite it, so even a supplied value is overwritten from the store.
      mockAdminServiceClient.executeHttpRequest.mockImplementation((method: string) =>
        method === 'GET' ? Promise.resolve({ id: 'rule-1', creDtTm: '2019-01-01T00:00:00.000Z' }) : Promise.resolve({ updated: true }),
      );

      await service.update('rule', 'rule-1', '1.0.0', { creDtTm: '2020-01-01T00:00:00.000Z' }, 'token', 'tenant-1');

      expect(sentBody().creDtTm).toBe('2019-01-01T00:00:00.000Z');
    });

    it('should preserve creDtTm from the stored record when the caller omits it', async () => {
      mockAdminServiceClient.executeHttpRequest.mockImplementation((method: string) =>
        method === 'GET' ? Promise.resolve({ id: 'rule-1', creDtTm: '2020-01-01T00:00:00.000Z' }) : Promise.resolve({ updated: true }),
      );

      await service.update('rule', 'rule-1', '1.0.0', { name: 'updated' }, 'token', 'tenant-1');

      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalledWith(
        'GET',
        '/v1/admin/configuration/rule/rule-1/1.0.0',
        'token',
        'tenant-1',
      );
      expect(sentBody().creDtTm).toBe('2020-01-01T00:00:00.000Z');
      expect(sentBody()).not.toHaveProperty('updDtTm');
    });

    it('should read the single-key path when preserving creDtTm for network_map', async () => {
      mockAdminServiceClient.executeHttpRequest.mockImplementation((method: string) =>
        method === 'GET' ? Promise.resolve({ cfg: '2.0.0', creDtTm: 'stored-creation-time' }) : Promise.resolve({}),
      );

      await service.update('network_map', 'ignored-id', '2.0.0', { name: 'nm' }, 'token', 'tenant-1');

      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalledWith(
        'GET',
        '/v1/admin/configuration/network_map/2.0.0',
        'token',
        'tenant-1',
      );
      expect(sentBody().creDtTm).toBe('stored-creation-time');
    });

    it('should preserve creDtTm from the stored record when a network map update omits it', async () => {
      mockAdminServiceClient.executeHttpRequest.mockImplementation((method: string) =>
        method === 'GET' ? Promise.resolve({ cfg: '2.0.0', creDtTm: 'stored-creation-time' }) : Promise.resolve({}),
      );

      await service.update('network_map', 'ignored-id', '2.0.0', { messages: [] }, 'token', 'tenant-1');

      expect(sentBody().creDtTm).toBe('stored-creation-time');
    });

    it('reads the stored record and ignores a caller-supplied creDtTm for a network map update', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});

      await service.update('network_map', 'ignored-id', '2.0.0', { creDtTm: '2020-01-01T00:00:00.000Z' }, 'token', 'tenant-1');

      const methods = mockAdminServiceClient.executeHttpRequest.mock.calls.map((c) => c[0]);
      // Issue #42: creDtTm is audit data taken from the stored record, so the
      // store is always read and the caller-supplied value is dropped when the
      // store has none — it is never sent back verbatim.
      expect(methods).toEqual(['GET', 'PUT']);
      expect(sentBody()).not.toHaveProperty('creDtTm');
    });

    it('rejects the update (503) when the preservation read fails, so creDtTm is not wiped', async () => {
      // Sending the PUT without creDtTm would erase the creation timestamp
      // (the #29 data loss) - so a transient read failure fails closed.
      mockAdminServiceClient.executeHttpRequest.mockImplementation((method: string) =>
        method === 'GET' ? Promise.reject(new Error('transient')) : Promise.resolve({ updated: true }),
      );

      await expect(service.update('network_map', 'ignored-id', '2.0.0', { messages: [] }, 'token', 'tenant-1')).rejects.toThrow(
        ServiceUnavailableException,
      );
      const methods = mockAdminServiceClient.executeHttpRequest.mock.calls.map((c) => c[0]);
      expect(methods).toEqual(['GET']);
    });

    it('should still update when the record is confirmed absent (create-style upsert)', async () => {
      // A 404 from admin-service is a confirmed absent record, not a
      // transient failure - the update proceeds and stamps a server-generated
      // creDtTm (like create) so the upserted row is not stored without one.
      mockAdminServiceClient.executeHttpRequest.mockImplementation((method: string) =>
        method === 'GET'
          ? Promise.reject(new HttpException({ message: 'not found', statusCode: 404 }, 404))
          : Promise.resolve({ updated: true }),
      );

      const result = await service.update('network_map', 'ignored-id', '2.0.0', { messages: [] }, 'token', 'tenant-1');
      expect(result).toEqual({ updated: true });
      // The PUT carries a server-generated creation timestamp.
      expect(sentBody().creDtTm).toEqual(expect.any(String));
      expect(Number.isNaN(Date.parse(sentBody().creDtTm as string))).toBe(false);
    });

    it('rejects the update (503) when an existing record is present but unreadable', async () => {
      // A 2xx with a non-record body means the row exists but its creDtTm is
      // unreadable. A full-replace PUT would erase the stored creation
      // timestamp, so the update fails closed (retryable 503) and no PUT is
      // sent.
      mockAdminServiceClient.executeHttpRequest.mockImplementation((method: string) =>
        method === 'GET' ? Promise.resolve('not-an-object') : Promise.resolve({ updated: true }),
      );

      await expect(
        service.update('rule', 'rule-1', '1.0.0', { name: 'x', creDtTm: '2020-01-01T00:00:00.000Z' }, 'token', 'tenant-1'),
      ).rejects.toThrow(ServiceUnavailableException);
      expect(putCall()).toBeUndefined();
    });

    it('fails closed (surfaces 403) when the preservation read is forbidden', async () => {
      // A full-replace PUT would wipe creDtTm, and we cannot read the stored
      // value to preserve it. Every config writer role is a subset of the
      // readers, so a genuine 403 here is anomalous — surface it rather than
      // send a PUT that silently erases the creation timestamp.
      const forbidden = new HttpException({ message: 'forbidden', statusCode: 403 }, 403);
      mockAdminServiceClient.executeHttpRequest.mockImplementation((method: string) =>
        method === 'GET' ? Promise.reject(forbidden) : Promise.resolve({ updated: true }),
      );

      await expect(service.update('network_map', 'ignored-id', '2.0.0', { messages: [] }, 'token', 'tenant-1')).rejects.toBe(forbidden);
      const methods = mockAdminServiceClient.executeHttpRequest.mock.calls.map((c) => c[0]);
      expect(methods).toEqual(['GET']);
    });

    it('does not send a forged creDtTm when the preservation read is forbidden', async () => {
      const forbidden = new HttpException({ message: 'forbidden', statusCode: 403 }, 403);
      mockAdminServiceClient.executeHttpRequest.mockImplementation((method: string) =>
        method === 'GET' ? Promise.reject(forbidden) : Promise.resolve({}),
      );

      await expect(
        service.update('rule', 'rule-1', '1.0.0', { name: 'x', creDtTm: '2020-01-01T00:00:00.000Z' }, 'token', 'tenant-1'),
      ).rejects.toBe(forbidden);
      // No PUT was sent, so the caller-supplied creDtTm never reached the store.
      const methods = mockAdminServiceClient.executeHttpRequest.mock.calls.map((c) => c[0]);
      expect(methods).toEqual(['GET']);
    });

    it('rethrows a 401 preservation-read failure as-is (not a 503)', async () => {
      // A stale/expired session is unrecoverable for this request and must
      // surface as itself, not be masked as a retryable 503.
      const unauthorized = new HttpException({ message: 'unauthorized', statusCode: 401 }, 401);
      mockAdminServiceClient.executeHttpRequest.mockImplementation((method: string) =>
        method === 'GET' ? Promise.reject(unauthorized) : Promise.resolve({ updated: true }),
      );

      await expect(service.update('network_map', 'ignored-id', '2.0.0', { messages: [] }, 'token', 'tenant-1')).rejects.toBe(unauthorized);
      const methods = mockAdminServiceClient.executeHttpRequest.mock.calls.map((c) => c[0]);
      expect(methods).toEqual(['GET']);
    });

    it('should not add creDtTm when the stored record has none', async () => {
      mockAdminServiceClient.executeHttpRequest.mockImplementation((method: string) =>
        method === 'GET' ? Promise.resolve({ id: 'rule-1' }) : Promise.resolve({}),
      );

      await service.update('rule', 'rule-1', '1.0.0', { name: 'updated' }, 'token');

      expect(sentBody()).not.toHaveProperty('creDtTm');
    });

    it('rejects the update (503) when the stored record is a non-object (unreadable)', async () => {
      mockAdminServiceClient.executeHttpRequest.mockImplementation((method: string) =>
        method === 'GET' ? Promise.resolve('not-an-object') : Promise.resolve({}),
      );

      await expect(service.update('rule', 'rule-1', '1.0.0', { name: 'updated' }, 'token')).rejects.toThrow(ServiceUnavailableException);
      expect(putCall()).toBeUndefined();
    });

    it('rejects the update (503) when the stored record is an array (unreadable)', async () => {
      // An array is an object but not a record: it has no creDtTm to preserve,
      // so a full-replace PUT would erase the stored timestamp.
      mockAdminServiceClient.executeHttpRequest.mockImplementation((method: string) =>
        method === 'GET' ? Promise.resolve([{ creDtTm: '2020-01-01T00:00:00.000Z' }]) : Promise.resolve({}),
      );

      await expect(service.update('rule', 'rule-1', '1.0.0', { name: 'updated' }, 'token')).rejects.toThrow(ServiceUnavailableException);
      expect(putCall()).toBeUndefined();
    });

    it('rejects a rule update (503) when the preservation read fails, so creDtTm is not wiped', async () => {
      // Same fail-closed rule applies to every table: a PUT without creDtTm
      // would erase the stored creation timestamp.
      mockAdminServiceClient.executeHttpRequest.mockImplementation((method: string) =>
        method === 'GET' ? Promise.reject(new Error('connection reset')) : Promise.resolve({ ok: true }),
      );

      await expect(service.update('rule', 'rule-1', '1.0.0', { name: 'updated' }, 'token')).rejects.toThrow(ServiceUnavailableException);
    });

    it('should not read the stored record for a non-object body', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});

      await service.update('rule', 'rule-1', '1.0.0', 'a-string-body' as unknown as Record<string, unknown>, 'token');

      const methods = mockAdminServiceClient.executeHttpRequest.mock.calls.map((c) => c[0]);
      expect(methods).toEqual(['PUT']);
    });
  });

  describe('delete', () => {
    it('should call executeHttpRequest with DELETE and correct path', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});

      await service.delete('network_map', 'map-1', '2.0.0', 'token', 'tenant-1');

      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalledWith(
        'DELETE',
        '/v1/admin/configuration/network_map/2.0.0',
        'token',
        'tenant-1',
      );
    });

    it('should use composite-key path for rule delete (with id segment)', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});

      await service.delete('rule', 'rule-1', '1.0.0', 'token', 'tenant-1');

      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalledWith(
        'DELETE',
        '/v1/admin/configuration/rule/rule-1/1.0.0',
        'token',
        'tenant-1',
      );
    });

    it('should use composite-key path for typology delete (with id segment)', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});

      await service.delete('typology', 'typ-1', '1.0.0', 'token');

      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalledWith(
        'DELETE',
        '/v1/admin/configuration/typology/typ-1/1.0.0',
        'token',
        undefined,
      );
    });

    it('should pass undefined tenantId when not provided', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});

      await service.delete('network_map', 'map-1', '2.0.0', 'token');

      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalledWith(
        'DELETE',
        '/v1/admin/configuration/network_map/2.0.0',
        'token',
        undefined,
      );
    });

    it('should use composite-key path for rule delete (with id segment)', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});

      await service.delete('rule', 'rule-1', '1.0.0', 'token', 'tenant-1');

      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalledWith(
        'DELETE',
        '/v1/admin/configuration/rule/rule-1/1.0.0',
        'token',
        'tenant-1',
      );
    });

    it('should use composite-key path for typology delete (with id segment)', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});

      await service.delete('typology', 'typ-1', '1.0.0', 'token');

      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalledWith(
        'DELETE',
        '/v1/admin/configuration/typology/typ-1/1.0.0',
        'token',
        undefined,
      );
    });
  });

  describe('buildQueryString (private, tested via list)', () => {
    it('forwards filters[active] through to the admin-service path unchanged', async () => {
      // The active-map check depends on the bracketed key surviving the proxy
      // hop; if it is rewritten or dropped, the lookup silently returns the
      // wrong page and the cross-page guard breaks.
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({ data: [], meta: { total: 0 } });

      await service.list('network_map', 'token', {
        'limit': '1',
        'offset': '0',
        'filters[active]': 'true',
      });

      const call = mockAdminServiceClient.executeHttpRequest.mock.calls[0];
      expect(call[1]).toContain('filters%5Bactive%5D=true');
    });

    it('should handle filters as JSON string', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});

      await service.list('rule', 'token', {
        limit: '10',
        offset: '0',
        filters: '{"active":true}',
      });

      const call = mockAdminServiceClient.executeHttpRequest.mock.calls[0];
      expect(call[1]).toContain('filters=');
    });

    it('should handle all query params together', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});

      await service.list('network_map', 'token', {
        limit: '50',
        offset: '100',
        sort: 'name',
        order: 'DESC',
        filters: '{"active":true}',
      });

      const call = mockAdminServiceClient.executeHttpRequest.mock.calls[0];
      expect(call[1]).toContain('limit=50');
      expect(call[1]).toContain('offset=100');
      expect(call[1]).toContain('sort=name');
      expect(call[1]).toContain('order=DESC');
      expect(call[1]).toContain('filters=');
    });

    it('should handle undefined values in query', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});

      await service.list('typology', 'token', {
        limit: undefined,
        offset: undefined,
        sort: undefined,
        order: undefined,
        filters: undefined,
      });

      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalledWith('GET', '/v1/admin/configuration/typology', 'token', undefined);
    });
  });

  describe('all table types', () => {
    it('should work with network_map table', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});
      await service.list('network_map', 'token', {});
      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalled();
    });

    it('should work with rule table', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});
      await service.list('rule', 'token', {});
      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalled();
    });

    it('should work with typology table', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});
      await service.list('typology', 'token', {});
      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalled();
    });
  });

  describe('activate', () => {
    it('should call executeHttpRequest with POST and correct activate path', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({ activated: true });

      await service.activate('1.0.0', { reloadMode: 'broadcast' }, 'token', 'tenant-1');

      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalledWith(
        'POST',
        '/v1/admin/configuration/network_map/1.0.0/activate',
        'token',
        'tenant-1',
        { reloadMode: 'broadcast' },
      );
    });

    it('should pass undefined tenantId when not provided', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});

      await service.activate('1.0.0', {}, 'token');

      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalledWith(
        'POST',
        '/v1/admin/configuration/network_map/1.0.0/activate',
        'token',
        undefined,
        {},
      );
    });
  });

  describe('deactivate', () => {
    it('should call executeHttpRequest with POST, correct deactivate path and empty body', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({ deactivated: true });

      await service.deactivate('1.0.0', 'token', 'tenant-1');

      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalledWith(
        'POST',
        '/v1/admin/configuration/network_map/1.0.0/deactivate',
        'token',
        'tenant-1',
        {},
      );
    });

    it('should pass undefined tenantId when not provided', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});

      await service.deactivate('1.0.0', 'token');

      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalledWith(
        'POST',
        '/v1/admin/configuration/network_map/1.0.0/deactivate',
        'token',
        undefined,
        {},
      );
    });
  });

  describe('reload', () => {
    it('should call executeHttpRequest with POST and correct reload path', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({ reloaded: true });

      await service.reload({ reloadMode: 'cascade' }, 'token', 'tenant-1');

      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalledWith(
        'POST',
        '/v1/admin/configuration/network_map/reload',
        'token',
        'tenant-1',
        { reloadMode: 'cascade' },
      );
    });

    it('should pass undefined tenantId when not provided', async () => {
      mockAdminServiceClient.executeHttpRequest.mockResolvedValue({});

      await service.reload({ reloadMode: 'broadcast' }, 'token');

      expect(mockAdminServiceClient.executeHttpRequest).toHaveBeenCalledWith(
        'POST',
        '/v1/admin/configuration/network_map/reload',
        'token',
        undefined,
        { reloadMode: 'broadcast' },
      );
    });
  });
});
