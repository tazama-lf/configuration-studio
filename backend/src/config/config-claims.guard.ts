import 'reflect-metadata';
import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata, applyDecorators, Post } from '@nestjs/common';
import { validateTokenAndClaims } from '@tazama-lf/auth-lib';
import { ConfigClaimsService } from './config-claims.service';
import type { AuthenticatedRequest } from '../auth/auth.types';

/**
 * Metadata marking a route as an activate-family action (activate/deactivate/
 * reload — a distinct permission class from write). Classification reads this
 * off the matched handler rather than parsing the URL: Nest routes
 * case-insensitively and HEAD runs the GET handler, so URL/method parsing is
 * fragile (an `ACTIVATE`/`Activate` segment or `HEAD` could slip into a weaker
 * class). Exported for the guard's spec.
 */
export const ACTIVATE_CLAIMS_METADATA = 'config:activate-claims';

/**
 * Marks a route as requiring the activate claim class. Use instead of a plain
 * `@Post(path)` for the activate/deactivate/reload handlers.
 */
export const ActivateAction = (path: string) => applyDecorators(Post(path), SetMetadata(ACTIVATE_CLAIMS_METADATA, true));

/** Request methods that read configuration. HEAD runs the GET handler, so it
 * must be gated like GET — otherwise `HEAD /config/...` skips the read claim. */
const READ_METHODS = new Set(['GET', 'HEAD']);

/** Request methods that mutate configuration. */
const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Route-class-aware claim gating for the config endpoints.
 *
 * TazamaAuthGuard authenticates the user; this guard authorizes the action:
 * read (GET/HEAD), write (POST/PUT/DELETE) or activate (activate/deactivate/
 * reload) against the env-configured claim lists (ANY-of semantics). An empty
 * list means "no gating" — the pre-existing behavior — so deploying without the
 * env vars changes nothing until the auth team publishes claim names.
 */
@Injectable()
export class ConfigClaimsGuard implements CanActivate {
  constructor(private readonly configClaims: ConfigClaimsService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const required = this.requiredClaimsFor(context, request);

    if (required.length === 0) {
      return true;
    }

    const token = request.user?.token?.tokenString;
    if (!token) {
      // Fail closed: never grant when there is no authenticated user. In the
      // normal pipeline TazamaAuthGuard has already rejected such a request,
      // but the guard must not authorize on missing input regardless.
      throw new ForbiddenException(`Missing required claims: ${required.join(', ')}`);
    }

    const validated = this.safeValidate(token, required);
    const hasAnyClaim = required.some((claim) => validated[claim] === true);
    if (!hasAnyClaim) {
      throw new ForbiddenException(`Missing required claims: ${required.join(', ')}`);
    }
    return true;
  }

  /**
   * Validate the token's claims without letting a verification error become a
   * 500. A token that lacks a `claims` field (or is otherwise malformed) makes
   * `validateTokenAndClaims` throw; for an authorization check that is simply
   * "no matching claim", so fail closed with 403 instead of a server error.
   */
  private safeValidate(token: string, required: string[]): Record<string, boolean> {
    try {
      return validateTokenAndClaims(token, required);
    } catch {
      return {};
    }
  }

  /**
   * Pick the env claim list for the matched handler.
   *
   * The activate class is detected from handler metadata (set by
   * {@link ActivateAction}), so it is independent of URL casing, trailing
   * slashes and query strings. Read (GET/HEAD) and write (POST/PUT/PATCH/
   * DELETE) otherwise follow the request method.
   */
  private requiredClaimsFor(context: ExecutionContext, request: AuthenticatedRequest): string[] {
    if (this.isActivateHandler(context)) {
      // Activate must never be weaker than write: an operator who gates writes
      // by setting only CONFIG_WRITE_CLAIMS must not leave activate/deactivate/
      // reload open to everyone. Fall back to the write list when no dedicated
      // activate list is configured; if neither is set, both are unset (no
      // gating), preserving the backwards-compatible default.
      const activate = this.configClaims.activateClaims;
      return activate.length > 0 ? activate : this.configClaims.writeClaims;
    }
    const method = (request.method ?? '').toUpperCase();
    if (READ_METHODS.has(method)) {
      return this.configClaims.readClaims;
    }
    if (WRITE_METHODS.has(method)) {
      return this.configClaims.writeClaims;
    }
    return [];
  }

  private isActivateHandler(context: ExecutionContext): boolean {
    const handler = context.getHandler?.();
    if (!handler) {
      return false;
    }
    return Reflect.getMetadata(ACTIVATE_CLAIMS_METADATA, handler) === true;
  }
}
