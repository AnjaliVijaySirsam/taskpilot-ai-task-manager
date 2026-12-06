import type { Request, RequestHandler } from 'express';
import type { ApiConfig } from '../config';
import { forbidden, unauthorized } from '../errors';
import type { AuthContext, Role } from '../types';
import { verifyToken } from './tokens';

/** Authentication: who is calling? Rejects with 401 unless a valid Bearer token is present. */
export function authenticate(config: ApiConfig): RequestHandler {
  return (req, _res, next) => {
    const [scheme, token] = req.header('authorization')?.split(' ') ?? [];
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      next(unauthorized());
      return;
    }
    try {
      req.auth = verifyToken(token, config.jwtSecret);
      next();
    } catch {
      next(unauthorized('Invalid or expired token'));
    }
  };
}

/** Authorization (coarse): is this role allowed on this route? Rejects with 403 otherwise. */
export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) {
      next(unauthorized());
    } else if (!roles.includes(req.auth.role)) {
      next(forbidden());
    } else {
      next();
    }
  };
}

export function getAuth(req: Request): AuthContext {
  if (!req.auth) throw unauthorized();
  return req.auth;
}
