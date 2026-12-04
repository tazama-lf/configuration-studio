import { configApi, ConfigApiService } from '@/features/config/services/configApi';

describe('ConfigApiService', () => {
  beforeEach(() => {
    localStorage.clear();
    jest.clearAllMocks();
  });

  describe('list', () => {
    it('fetches list with query params', async () => {
      const mockData = { data: [{ id: '1', cfg: '1.0.0' }], meta: { total: 1, limit: 20, offset: 0 } };
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => mockData,
        text: async () => JSON.stringify(mockData,),
      }) as unknown as typeof fetch;

      const result = await configApi.list('rule', { limit: 20, offset: 0 });
      expect(result.data).toHaveLength(1);
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/config/rule?'),
        expect.objectContaining({ method: 'GET' }),
      );
    });

    it('includes sort and order params', async () => {
      const mockData = { data: [], meta: { total: 0, limit: 20, offset: 0 } };
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => mockData,
        text: async () => JSON.stringify(mockData,),
      }) as unknown as typeof fetch;

      await configApi.list('typology', { limit: 20, offset: 0, sort: 'id', order: 'ASC' });
      const url = (global.fetch as jest.Mock).mock.calls[0][0] as string;
      expect(url).toContain('sort=id');
      expect(url).toContain('order=ASC');
    });

    it('includes filter params', async () => {
      const mockData = { data: [], meta: { total: 0, limit: 20, offset: 0 } };
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => mockData,
        text: async () => JSON.stringify(mockData,),
      }) as unknown as typeof fetch;

      await configApi.list('network_map', { limit: 'all', offset: 0, filters: { active: 'true' } });
      const url = (global.fetch as jest.Mock).mock.calls[0][0] as string;
      expect(url).toContain('filters%5Bactive%5D=true');
    });

    it('skips empty filter values', async () => {
      const mockData = { data: [], meta: { total: 0, limit: 20, offset: 0 } };
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => mockData,
        text: async () => JSON.stringify(mockData,),
      }) as unknown as typeof fetch;

      await configApi.list('rule', { limit: 20, offset: 0, filters: { active: '' } });
      const url = (global.fetch as jest.Mock).mock.calls[0][0] as string;
      expect(url).not.toContain('filters');
    });

    it('throws on 401', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({}),
        text: async () => JSON.stringify(({}),),
      }) as unknown as typeof fetch;

      await expect(configApi.list('rule', { limit: 20, offset: 0 })).rejects.toThrow(
        'Session expired. Please log in again.',
      );
    });

    it('throws on non-ok with error message', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: async () => ({ message: 'Server error' }),
        text: async () => JSON.stringify(({ message: 'Server error' }),),
      }) as unknown as typeof fetch;

      await expect(configApi.list('rule', { limit: 20, offset: 0 })).rejects.toThrow('Server error');
    });

    it('throws on non-ok with default message', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: async () => { throw new Error('parse error'); },
        text: async () => { throw new Error('parse error'); },
      }) as unknown as typeof fetch;

      await expect(configApi.list('rule', { limit: 20, offset: 0 })).rejects.toThrow(
        'HTTP error! status: 500',
      );
    });
  });

  describe('getById', () => {
    it('fetches by id and cfg for rule', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ id: '1', cfg: '1.0.0' }),
        text: async () => JSON.stringify(({ id: '1', cfg: '1.0.0' }),),
      }) as unknown as typeof fetch;

      await configApi.getById('rule', 'testid', '1.0.0');
      const url = (global.fetch as jest.Mock).mock.calls[0][0] as string;
      expect(url).toContain('/config/rule/testid/1.0.0');
    });

    it('fetches by cfg only for network_map', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ cfg: '1.0.0' }),
        text: async () => JSON.stringify(({ cfg: '1.0.0' }),),
      }) as unknown as typeof fetch;

      await configApi.getById('network_map', 'testid', '1.0.0');
      const url = (global.fetch as jest.Mock).mock.calls[0][0] as string;
      expect(url).toContain('/config/network-map/1.0.0');
      expect(url).not.toContain('testid');
    });

    it('fetches by id and cfg for typology', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ id: '1', cfg: '1.0.0' }),
        text: async () => JSON.stringify(({ id: '1', cfg: '1.0.0' }),),
      }) as unknown as typeof fetch;

      await configApi.getById('typology', 'testid', '1.0.0');
      const url = (global.fetch as jest.Mock).mock.calls[0][0] as string;
      expect(url).toContain('/config/typology/testid/1.0.0');
    });
  });

  describe('create', () => {
    it('sends POST request', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 201,
        json: async () => ({ id: '1' }),
        text: async () => JSON.stringify(({ id: '1' }),),
      }) as unknown as typeof fetch;

      await configApi.create('rule', { id: 'test' });
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/config/rule'),
        expect.objectContaining({ method: 'POST' }),
      );
    });
  });

  describe('update', () => {
    it('sends PUT request for rule', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ id: '1' }),
        text: async () => JSON.stringify(({ id: '1' }),),
      }) as unknown as typeof fetch;

      await configApi.update('rule', 'testid', '1.0.0', { id: 'test' });
      const url = (global.fetch as jest.Mock).mock.calls[0][0] as string;
      expect(url).toContain('/config/rule/testid/1.0.0');
    });

    it('sends PUT request for network_map', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ cfg: '1.0.0' }),
        text: async () => JSON.stringify(({ cfg: '1.0.0' }),),
      }) as unknown as typeof fetch;

      await configApi.update('network_map', 'testid', '1.0.0', { cfg: '1.0.0' });
      const url = (global.fetch as jest.Mock).mock.calls[0][0] as string;
      expect(url).toContain('/config/network-map/1.0.0');
    });

    it('sends PUT request for typology', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ id: '1' }),
        text: async () => JSON.stringify(({ id: '1' }),),
      }) as unknown as typeof fetch;

      await configApi.update('typology', 'testid', '1.0.0', { id: 'test' });
      const url = (global.fetch as jest.Mock).mock.calls[0][0] as string;
      expect(url).toContain('/config/typology/testid/1.0.0');
    });
  });

  describe('delete', () => {
    it('sends DELETE request', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ success: true }),
        text: async () => JSON.stringify(({ success: true }),),
      }) as unknown as typeof fetch;

      const result = await configApi.delete('rule', 'testid', '1.0.0');
      expect(global.fetch).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ method: 'DELETE' }),
      );
      expect(result).toEqual({ success: true });
    });

    it('does not send a Content-Type header on a body-less DELETE', async () => {
      // Fastify rejects Content-Type: application/json with an empty body (400),
      // so delete must omit it while keeping the auth headers.
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ success: true }),
        text: async () => JSON.stringify({ success: true }),
      }) as unknown as typeof fetch;

      await configApi.delete('rule', 'testid', '1.0.0');
      const headers = (global.fetch as jest.Mock).mock.calls[0][1].headers as Record<string, string>;
      expect(headers['Content-Type']).toBeUndefined();
      expect(headers.Accept).toBe('application/json');
    });

    it('returns undefined when response json fails', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 204,
        json: async () => { throw new Error('no body'); },
        text: async () => { throw new Error('no body'); },
      }) as unknown as typeof fetch;

      const result = await configApi.delete('rule', 'testid', '1.0.0');
      expect(result).toBeUndefined();
    });

    it('throws on 401', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 401,
        json: async () => ({}),
        text: async () => JSON.stringify(({}),),
      }) as unknown as typeof fetch;

      await expect(configApi.delete('rule', 'testid', '1.0.0')).rejects.toThrow(
        'Session expired. Please log in again.',
      );
    });

    it('throws on non-ok with error message', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: async () => ({ message: 'Delete failed' }),
        text: async () => JSON.stringify(({ message: 'Delete failed' }),),
      }) as unknown as typeof fetch;

      await expect(configApi.delete('rule', 'testid', '1.0.0')).rejects.toThrow('Delete failed');
    });

    it('sends DELETE request for network_map', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ success: true }),
        text: async () => JSON.stringify(({ success: true }),),
      }) as unknown as typeof fetch;

      await configApi.delete('network_map', 'testid', '1.0.0');
      const url = (global.fetch as jest.Mock).mock.calls[0][0] as string;
      expect(url).toContain('/config/network-map/1.0.0');
      expect(url).not.toContain('testid');
    });

    it('throws on non-ok with default message', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: async () => { throw new Error('parse error'); },
        text: async () => { throw new Error('parse error'); },
      }) as unknown as typeof fetch;

      await expect(configApi.delete('rule', 'testid', '1.0.0')).rejects.toThrow(
        'HTTP error! status: 500',
      );
    });
  });

  describe('activateNetworkMap', () => {
    it('sends POST activate request', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ success: true }),
        text: async () => JSON.stringify(({ success: true }),),
      }) as unknown as typeof fetch;

      await configApi.activateNetworkMap('1.0.0', 'broadcast');
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/activate'),
        expect.objectContaining({ method: 'POST' }),
      );
    });

    it('defaults reloadMode to none', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({}),
        text: async () => JSON.stringify(({}),),
      }) as unknown as typeof fetch;

      await configApi.activateNetworkMap('1.0.0');
      const body = JSON.parse((global.fetch as jest.Mock).mock.calls[0][1].body);
      expect(body.reloadMode).toBe('none');
    });
  });

  describe('deactivateNetworkMap', () => {
    it('sends POST deactivate request', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ success: true }),
        text: async () => JSON.stringify(({ success: true }),),
      }) as unknown as typeof fetch;

      await configApi.deactivateNetworkMap('1.0.0');
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/deactivate'),
        expect.objectContaining({ method: 'POST' }),
      );
    });
  });

  describe('reloadNetworkMap', () => {
    it('sends POST reload request', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ success: true }),
        text: async () => JSON.stringify(({ success: true }),),
      }) as unknown as typeof fetch;

      await configApi.reloadNetworkMap('broadcast');
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/reload'),
        expect.objectContaining({ method: 'POST' }),
      );
    });
  });

  describe('configApi instance', () => {
    it('is an instance of ConfigApiService', () => {
      expect(configApi).toBeInstanceOf(ConfigApiService);
    });
  });

  describe('getAuthHeaders with token', () => {
    it('includes Authorization header when token exists', async () => {
      localStorage.setItem('authToken', 'test-token');
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ data: [], meta: { total: 0, limit: 20, offset: 0 } }),
        text: async () => JSON.stringify(({ data: [], meta: { total: 0, limit: 20, offset: 0 } }),),
      }) as unknown as typeof fetch;

      await configApi.list('rule', { limit: 20, offset: 0 });
      const headers = (global.fetch as jest.Mock).mock.calls[0][1].headers;
      expect(headers.Authorization).toBe('Bearer test-token');
    });
  });

  describe('listAll', () => {
    it('keeps paging until every record is loaded', async () => {
      const page1 = {
        data: Array.from({ length: 100 }, (_, i) => ({ id: `${i}` })),
        meta: { total: 150, limit: 100, offset: 0 },
      };
      const page2 = {
        data: Array.from({ length: 50 }, (_, i) => ({ id: `${100 + i}` })),
        meta: { total: 150, limit: 100, offset: 100 },
      };
      const asResponse = (body: unknown): Response =>
        ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) }) as unknown as Response;
      global.fetch = jest
        .fn()
        .mockResolvedValueOnce(asResponse(page1))
        .mockResolvedValueOnce(asResponse(page2)) as unknown as typeof fetch;

      const result = await configApi.listAll('rule');
      expect(result).toHaveLength(150);
      expect(global.fetch).toHaveBeenCalledTimes(2);
    });

    it('throws instead of silently truncating past the page ceiling', async () => {
      const endless = {
        data: Array.from({ length: 100 }, (_, i) => ({ id: `${i}` })),
        // More rows than MAX_PAGES (100) * PAGE_SIZE (100) can return.
        meta: { total: 1_000_000, limit: 100, offset: 0 },
      };
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => endless,
        text: async () => JSON.stringify(endless),
      }) as unknown as typeof fetch;

      await expect(configApi.listAll('rule')).rejects.toThrow(/more than 10000 rows/);
    });

    it('stops paging when the response has no meta total', async () => {
      const page = { data: [{ id: 'a' }, { id: 'b' }], meta: {} };
      const asResponse = (body: unknown): Response =>
        ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) }) as unknown as Response;
      global.fetch = jest.fn().mockResolvedValue(asResponse(page)) as unknown as typeof fetch;
      // No meta.total: `?? all.length` is used and a short page ends the loop.
      expect(await configApi.listAll('rule')).toHaveLength(2);
    });

    it('handles a response body that has no meta field at all', async () => {
      const page = { data: [{ id: 'a' }] };
      const asResponse = (body: unknown): Response =>
        ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) }) as unknown as Response;
      global.fetch = jest.fn().mockResolvedValue(asResponse(page)) as unknown as typeof fetch;
      expect(await configApi.listAll('rule')).toHaveLength(1);
    });
  });

  describe('response body handling', () => {
    it('returns undefined for a 204 No Content from a non-delete request', async () => {
      // Exercises the HTTP_NO_CONTENT short-circuit in handleResponse.
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 204,
        json: async () => {
          throw new Error('no body');
        },
        text: async () => {
          throw new Error('no body');
        },
      }) as unknown as typeof fetch;

      expect(await configApi.getById('rule', 'id', '1.0.0')).toBeUndefined();
    });

    it('returns undefined for a 200 response with an empty body', async () => {
      global.fetch = jest.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({}),
        text: async () => '',
      }) as unknown as typeof fetch;

      expect(await configApi.list('rule', { limit: 20, offset: 0 })).toBeUndefined();
    });
  });
});
