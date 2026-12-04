import { ForbiddenException } from '@nestjs/common';
import { validateTokenAndClaims } from '@tazama-lf/auth-lib';
import { ACTIVATE_CLAIMS_METADATA, ActivateAction, ConfigClaimsGuard } from './config-claims.guard';
import { ConfigClaimsService } from './config-claims.service';

describe('ConfigClaimsGuard', () => {
  const plainHandler = (): void => {};
  const activateHandler = (): void => {};
  Reflect.defineMetadata(ACTIVATE_CLAIMS_METADATA, true, activateHandler);

  const makeContext = (method: string, path: string, token?: string, handler: () => void = plainHandler) =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({
          method,
          path,
          user: token ? { token: { tokenString: token } } : undefined,
        }),
      }),
      getHandler: () => handler,
    }) as never;

  describe('with no configured claims', () => {
    const service = new ConfigClaimsService({ get: () => undefined } as never);
    const guard = new ConfigClaimsGuard(service);

    it('allows any request when no claims are configured (no gating)', () => {
      expect(guard.canActivate(makeContext('POST', '/config/rule', 'tok'))).toBe(true);
    });

    it('allows requests without a user when nothing is gated', () => {
      // No claim list configured -> no gating at all, so this returns early
      // before the missing-user check.
      expect(guard.canActivate(makeContext('POST', '/config/rule'))).toBe(true);
    });
  });

  describe('with configured claims', () => {
    const service = new ConfigClaimsService({
      get: (key: string) =>
        ({
          CONFIG_READ_CLAIMS: 'GET_CONFIG',
          CONFIG_WRITE_CLAIMS: 'POST_CONFIG,PUT_CONFIG,DELETE_CONFIG',
          CONFIG_ACTIVATE_CLAIMS: 'ACTIVATE_CONFIG',
        })[key],
    } as never);
    const guard = new ConfigClaimsGuard(service);

    it('allows a write when the token carries one of the write claims', () => {
      jest.mocked(validateTokenAndClaims).mockReturnValue({
        POST_CONFIG: true,
        PUT_CONFIG: false,
        DELETE_CONFIG: false,
      });
      expect(guard.canActivate(makeContext('POST', '/config/rule', 'tok'))).toBe(true);
    });

    it('rejects a write with 403 when no write claim is present', () => {
      jest.mocked(validateTokenAndClaims).mockReturnValue({
        POST_CONFIG: false,
        PUT_CONFIG: false,
        DELETE_CONFIG: false,
      });
      expect(() => guard.canActivate(makeContext('POST', '/config/rule', 'tok'))).toThrow(ForbiddenException);
    });

    it('uses the read claim list for GET routes', () => {
      jest.mocked(validateTokenAndClaims).mockReturnValue({ GET_CONFIG: true });
      expect(guard.canActivate(makeContext('GET', '/config/rule', 'tok'))).toBe(true);
      expect(validateTokenAndClaims).toHaveBeenCalledWith('tok', ['GET_CONFIG']);
    });

    it('uses the read claim list for HEAD routes (HEAD runs the GET handler)', () => {
      // HEAD is served by the GET handler; without treating it as a read it fell
      // through the method switch and skipped the read claim entirely.
      jest.mocked(validateTokenAndClaims).mockReturnValue({});
      expect(() => guard.canActivate(makeContext('HEAD', '/config/rule', 'tok'))).toThrow(ForbiddenException);
      expect(validateTokenAndClaims).toHaveBeenCalledWith('tok', ['GET_CONFIG']);
    });

    it('rejects with 403 when there is no authenticated user', () => {
      // With claims configured the guard must fail closed: no token -> 403,
      // never a permissive `true`.
      expect(() => guard.canActivate(makeContext('POST', '/config/rule'))).toThrow(ForbiddenException);
    });

    it('routes activate to the write claim list when no activate claims are configured', () => {
      // An operator gating writes by setting only CONFIG_WRITE_CLAIMS must not
      // leave activate/deactivate/reload open — activate falls back to write.
      const writeOnlyService = new ConfigClaimsService({
        get: (key: string) => ({ CONFIG_WRITE_CLAIMS: 'POST_CONFIG,PUT_CONFIG' })[key],
      } as never);
      const writeOnlyGuard = new ConfigClaimsGuard(writeOnlyService);
      jest.mocked(validateTokenAndClaims).mockReturnValue({ POST_CONFIG: true });
      expect(writeOnlyGuard.canActivate(makeContext('POST', '/config/network-map/1.0.0/activate', 'tok', activateHandler))).toBe(true);
      expect(validateTokenAndClaims).toHaveBeenCalledWith('tok', ['POST_CONFIG', 'PUT_CONFIG']);
    });

    it('rejects activate with 403 when only write claims are set and none are held', () => {
      const writeOnlyService = new ConfigClaimsService({
        get: (key: string) => ({ CONFIG_WRITE_CLAIMS: 'POST_CONFIG,PUT_CONFIG' })[key],
      } as never);
      const writeOnlyGuard = new ConfigClaimsGuard(writeOnlyService);
      jest.mocked(validateTokenAndClaims).mockReturnValue({ POST_CONFIG: false, PUT_CONFIG: false });
      expect(() => writeOnlyGuard.canActivate(makeContext('POST', '/config/network-map/1.0.0/activate', 'tok', activateHandler))).toThrow(
        ForbiddenException,
      );
    });

    it('routes an @ActivateAction handler to the activate claim list regardless of URL casing', () => {
      // Classification is driven by the matched handler, not the URL, so mixed
      // case (Activate) and trailing slashes no longer reach a weaker class.
      jest.mocked(validateTokenAndClaims).mockReturnValue({ ACTIVATE_CONFIG: true });
      expect(guard.canActivate(makeContext('POST', '/config/network-map/1.0.0/Activate', 'tok', activateHandler))).toBe(true);
      expect(validateTokenAndClaims).toHaveBeenCalledWith('tok', ['ACTIVATE_CONFIG']);
    });

    it('keeps a plain POST on the write claim list (never treated as activate)', () => {
      // A POST whose handler is NOT marked ActivateAction is a write even if the
      // URL happens to end in /activate — closing the case-bypass at the source.
      jest.mocked(validateTokenAndClaims).mockReturnValue({ POST_CONFIG: true });
      expect(guard.canActivate(makeContext('POST', '/config/rule/1.0.0/activate', 'tok', plainHandler))).toBe(true);
      expect(validateTokenAndClaims).toHaveBeenCalledWith('tok', ['POST_CONFIG', 'PUT_CONFIG', 'DELETE_CONFIG']);
    });

    it('rejects with 403 (not 500) when the token has no usable claims', () => {
      // A token without a `claims` field makes validateTokenAndClaims throw;
      // for authorization that is "no matching claim" -> 403, never a 500.
      jest.mocked(validateTokenAndClaims).mockImplementation(() => {
        throw new Error('Token has no claims');
      });
      expect(() => guard.canActivate(makeContext('GET', '/config/rule', 'tok'))).toThrow(ForbiddenException);
    });

    it('ActivateAction marks the decorated handler with the activate metadata', () => {
      class Controller {
        route(): void {}
      }
      const descriptor = Object.getOwnPropertyDescriptor(Controller.prototype, 'route')!;
      ActivateAction('network-map/:cfg/activate')(Controller.prototype, 'route', descriptor);
      const handler: unknown = Object.getOwnPropertyDescriptor(Controller.prototype, 'route')?.value;
      expect(Reflect.getMetadata(ACTIVATE_CLAIMS_METADATA, handler as () => void)).toBe(true);
    });
  });

  describe('edge branches', () => {
    const service = new ConfigClaimsService({
      get: (key: string) => ({ CONFIG_READ_CLAIMS: 'GET_CONFIG', CONFIG_WRITE_CLAIMS: 'POST_CONFIG' })[key],
    } as never);
    const guard = new ConfigClaimsGuard(service);

    const contextWithout = (request: Record<string, unknown>, handler: unknown) =>
      ({
        switchToHttp: () => ({ getRequest: () => request }),
        getHandler: () => handler,
      }) as never;

    it('treats a missing HTTP method as an unrecognized verb (no claim list)', () => {
      // request.method undefined exercises the `?? ''` fallback and the
      // no-read/no-write `return []` path.
      jest.mocked(validateTokenAndClaims).mockReturnValue({});
      const ctx = contextWithout({ user: { token: { tokenString: 'tok' } } }, plainHandler);
      expect(guard.canActivate(ctx)).toBe(true);
    });

    it('treats a handler-less context as a non-activate route', () => {
      // getHandler() returns undefined -> isActivateHandler must return false and
      // fall through to the method-based write list.
      jest.mocked(validateTokenAndClaims).mockReturnValue({ POST_CONFIG: true });
      const ctx = contextWithout({ method: 'POST', user: { token: { tokenString: 'tok' } } }, undefined);
      expect(guard.canActivate(ctx)).toBe(true);
      expect(validateTokenAndClaims).toHaveBeenCalledWith('tok', ['POST_CONFIG']);
    });
  });
});

jest.mock('@tazama-lf/auth-lib', () => ({
  validateTokenAndClaims: jest.fn(),
}));
