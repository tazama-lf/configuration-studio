import { API_CONFIG } from '../../../shared/config/api.config';

const HTTP_UNAUTHORIZED = 401;
const HEX_RADIX = 16;
const HEX_PAD_SLICE = -2;
const FIRST_CHAR_INDEX = 0;

export interface LoginCredentials {
  username: string;
  password: string;
}

/** HTTP error that preserves the status so callers can branch on it (e.g. 429). */
export class AuthRequestError extends Error {
  readonly status: number;
  constructor(status: number, message?: string) {
    super(message ?? `HTTP error! status: ${status}`);
    this.name = 'AuthRequestError';
    this.status = status;
  }
}

export interface AuthResponse {
  message: string;
  token: string;
}

export interface User {
  id: string;
  username: string;
  email?: string;
  claims?: string[];
  tenantId?: string;
}

interface JWTPayload {
  sub?: string;
  clientId?: string;
  preferred_username?: string;
  username?: string;
  email?: string;
  claims?: string[];
  realm_access?: { roles?: string[] };
  tenantId?: string;
  tokenString?: string;
  /** Expiry (seconds since epoch) of the inner token, when present. */
  exp?: number;
}

export class AuthApiService {
  private readonly authBaseURL: string;
  private readonly defaultHeaders: Record<string, string>;

  constructor() {
    this.authBaseURL = API_CONFIG.AUTH_BASE_URL;
    this.defaultHeaders = API_CONFIG.DEFAULT_HEADERS;
  }

  private async authRequest<T>(
    endpoint: string,
    config: {
      method?: string;
      body?: unknown;
      headers?: Record<string, string>;
    } = {},
  ): Promise<T> {
    const url = `${this.authBaseURL}${endpoint}`;
    const token = localStorage.getItem('authToken');

    const headers = {
      ...this.defaultHeaders,
      ...config.headers,
      ...(token && { Authorization: `Bearer ${token}` }),
    };

    try {
      const response = await fetch(url, {
        method: config.method ?? 'GET',
        headers,
        body: config.body ? JSON.stringify(config.body) : undefined,
      });

      if (response.status === HTTP_UNAUTHORIZED) {
        if (endpoint !== API_CONFIG.ENDPOINTS.AUTH.LOGIN) {
          localStorage.removeItem('authToken');
          localStorage.removeItem('user');
        }

        throw new AuthRequestError(HTTP_UNAUTHORIZED, 'Unauthorized - Token expired');
      }

      if (!response.ok) {
        // Keep the status (and the server's message) so the UI can distinguish
        // e.g. a 429 rate-limit from a generic failure.
        const data = (await response.json().catch(() => ({}))) as {
          message?: string;
        };
        throw new AuthRequestError(response.status, data.message);
      }

      return (await response.json()) as T;
    } catch (error) {
      // A fetch TypeError is how the browser reports a failed network
      // request (DNS, refused connection, offline). Everything else keeps
      // its original error — matching on message text is brittle.
      if (error instanceof TypeError) {
        throw new Error('Network error', { cause: error });
      }
      throw error;
    }
  }

  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    return await this.authRequest<AuthResponse>(
      API_CONFIG.ENDPOINTS.AUTH.LOGIN,
      {
        method: 'POST',
        body: credentials,
      },
    );
  }

  private static decodeBase64Url(base64Url: string): string {
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
    return decodeURIComponent(
      atob(base64)
        .split('')
        .map(
          (c) =>
            '%' +
            ('00' + c.charCodeAt(FIRST_CHAR_INDEX).toString(HEX_RADIX)).slice(
              HEX_PAD_SLICE,
            ),
        )
        .join(''),
    );
  }

  private static parseInnerToken(payload: JWTPayload): JWTPayload {
    if (!payload.tokenString) return payload;
    try {
      const [, innerBase64Url] = payload.tokenString.split('.');
      if (!innerBase64Url) return payload;
      return JSON.parse(
        AuthApiService.decodeBase64Url(innerBase64Url),
      ) as JWTPayload;
    } catch {
      return payload;
    }
  }

  private static buildUserFromPayload(
    payload: JWTPayload,
    innerPayload: JWTPayload,
  ): User {
    return {
      id: innerPayload.sub ?? payload.sub ?? payload.clientId ?? 'unknown',
      username:
        innerPayload.preferred_username ??
        innerPayload.username ??
        payload.preferred_username ??
        payload.username ??
        innerPayload.sub ??
        payload.sub ??
        'user',
      email: innerPayload.email ?? payload.email,
      claims: payload.claims ?? innerPayload.realm_access?.roles ?? [],
      // Used exactly as the token carries it: the backend matches tenants
      // case-sensitively, so lowercasing broke tenants with capital letters.
      tenantId: payload.tenantId ?? innerPayload.tenantId,
    };
  }

  static decodeToken(token: string): User | null {
    try {
      const [, base64Url] = token.split('.');
      if (!base64Url) {
        return null;
      }
      const jsonPayload = AuthApiService.decodeBase64Url(base64Url);
      const payload = JSON.parse(jsonPayload) as JWTPayload;
      const innerPayload = AuthApiService.parseInnerToken(payload);
      return AuthApiService.buildUserFromPayload(payload, innerPayload);
    } catch {
      return null;
    }
  }

  /**
   * Extract the token's expiry (seconds since epoch) — the expiry that
   * governs this session is the OUTER token's `exp`, not the wrapped inner
   * token's. The inner token can legitimately outlive it, so preferring the
   * inner value restored sessions for up to the inner lifetime after the
   * outer token had already expired. Returns null when the token carries no
   * exp claim.
   */
  static getTokenExpiry(token: string): number | null {
    try {
      const [, base64Url] = token.split('.');
      if (!base64Url) {
        return null;
      }
      const payload = JSON.parse(AuthApiService.decodeBase64Url(base64Url)) as JWTPayload;
      // Preserve the original behaviour for tokens that only expose an inner
      // exp; otherwise trust the outer exp that actually gates the session.
      if (typeof payload.exp === 'number') {
        return payload.exp;
      }
      const innerPayload = AuthApiService.parseInnerToken(payload);
      return innerPayload.exp ?? null;
    } catch {
      return null;
    }
  }
}

export const authApi = new AuthApiService();
