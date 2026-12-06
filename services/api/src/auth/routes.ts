import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import type { ApiConfig } from '../config';
import { conflict, notFound, unauthorized } from '../errors';
import type { InMemoryStore } from '../store';
import type { PublicUser, User } from '../types';
import { parse } from '../validate';
import { authenticate, getAuth } from './middleware';
import { signToken } from './tokens';

const registerSchema = z.object({
  email: z.string().email().max(200),
  name: z.string().trim().min(1).max(80),
  password: z.string().min(8).max(100),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(100),
});

// Compared against when the email is unknown so response time doesn't reveal which emails exist.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

const toPublic = ({ passwordHash: _omit, ...rest }: User): PublicUser => rest;

export function authRoutes(config: ApiConfig, store: InMemoryStore): Router {
  const router = Router();
  const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 100, standardHeaders: true, legacyHeaders: false });

  router.post('/register', limiter, async (req, res) => {
    const { email, name, password } = parse(registerSchema, req.body);
    if (store.findUserByEmail(email)) throw conflict('An account with that email already exists');
    // Role is never read from the request body: self-registration always yields a "member".
    const user = store.addUser({ email, name, role: 'member', passwordHash: await bcrypt.hash(password, 10) });
    res.status(201).json({ token: signToken(user, config), user: toPublic(user) });
  });

  router.post('/login', limiter, async (req, res) => {
    const { email, password } = parse(loginSchema, req.body);
    const user = store.findUserByEmail(email);
    const passwordOk = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !passwordOk) throw unauthorized('Invalid email or password');
    res.json({ token: signToken(user, config), user: toPublic(user) });
  });

  router.get('/me', authenticate(config), (req, res) => {
    const user = store.findUserById(getAuth(req).userId);
    if (!user) throw notFound('User no longer exists');
    res.json({ user: toPublic(user) });
  });

  return router;
}
