import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { authenticate, requireRole } from './auth/middleware';
import { authRoutes } from './auth/routes';
import type { ApiConfig } from './config';
import { errorHandler, notFound } from './errors';
import { createSeededStore } from './seed';
import type { InMemoryStore } from './store';
import { taskRoutes } from './tasks/routes';
import { userRoutes } from './users/routes';

/** App factory (no listen) so tests can mount it with supertest and inject their own store. */
export function createApp(config: ApiConfig, store: InMemoryStore = createSeededStore()): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: config.clientOrigin }));
  app.use(express.json({ limit: '50kb' }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'api' });
  });

  const requireAuth = authenticate(config);
  app.use('/auth', authRoutes(config, store));
  app.use('/tasks', requireAuth, taskRoutes(store));
  app.use('/users', requireAuth, requireRole('admin'), userRoutes(store));

  app.use((_req, _res, next) => next(notFound('Route not found')));
  app.use(errorHandler);
  return app;
}
