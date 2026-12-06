import { Router } from 'express';
import type { InMemoryStore } from '../store';

/** Mounted behind authenticate + requireRole('admin'). Never returns password hashes. */
export function userRoutes(store: InMemoryStore): Router {
  const router = Router();
  router.get('/', (_req, res) => {
    res.json({ users: store.listUsers() });
  });
  return router;
}
