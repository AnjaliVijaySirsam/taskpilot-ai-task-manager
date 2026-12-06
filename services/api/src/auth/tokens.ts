import jwt, { type SignOptions } from 'jsonwebtoken';
import type { ApiConfig } from '../config';
import type { AuthContext, PublicUser } from '../types';

/** Issue a short-lived HS256 token. Role and name are claims so other services can authorize without a lookup. */
export function signToken(user: Pick<PublicUser, 'id' | 'role' | 'name'>, config: ApiConfig): string {
  return jwt.sign({ role: user.role, name: user.name }, config.jwtSecret, {
    subject: user.id,
    expiresIn: config.jwtExpiresIn as SignOptions['expiresIn'],
    algorithm: 'HS256',
  });
}

/** Verify signature + expiry (algorithm pinned) and return the identity the token carries. */
export function verifyToken(token: string, secret: string): AuthContext {
  const payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
  if (
    typeof payload === 'string' ||
    typeof payload.sub !== 'string' ||
    (payload.role !== 'admin' && payload.role !== 'member')
  ) {
    throw new Error('Malformed token');
  }
  return { userId: payload.sub, role: payload.role };
}
