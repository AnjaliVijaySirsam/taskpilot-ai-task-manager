import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import type { AgentConfig } from './config';
import { HttpError } from './errors';

/**
 * Verifies the same JWT the API issues (shared HS256 secret). The raw token is kept on the
 * request so it can be forwarded: the agent never holds privileges beyond the caller's own.
 */
export function authenticate(config: AgentConfig): RequestHandler {
  return (req, _res, next) => {
    const [scheme, token] = req.header('authorization')?.split(' ') ?? [];
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      next(new HttpError(401, 'Authentication required'));
      return;
    }
    try {
      const payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
      if (
        typeof payload === 'string' ||
        typeof payload.sub !== 'string' ||
        (payload.role !== 'admin' && payload.role !== 'member')
      ) {
        throw new Error('Malformed token');
      }
      req.identity = {
        userId: payload.sub,
        role: payload.role,
        name: typeof payload.name === 'string' ? payload.name : 'there',
        token,
      };
      next();
    } catch {
      next(new HttpError(401, 'Invalid or expired token'));
    }
  };
}
