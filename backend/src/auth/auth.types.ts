import type { TazamaToken, ClaimValidationResult } from '@tazama-lf/auth-lib';
import type { FastifyRequest } from 'fastify';

export interface AuthenticatedUser {
  token: TazamaToken;
  validated: ClaimValidationResult;
  validClaims: string[];
  tenantId: string;
  userId: string;
  actorName?: string;
  actorRole: string;
  actorEmail?: string;
  sourceIP?: string;
  allowedStatuses?: string[];
}

// The backend now runs on the Fastify adapter, so the request object is a
// FastifyRequest (express-compatible members like `headers`, `method`, `ip`
// and `socket` are still present). `user` is populated by TazamaAuthGuard.
export interface AuthenticatedRequest extends FastifyRequest {
  user: AuthenticatedUser;
}

export type { ClaimValidationResult, TazamaToken };
