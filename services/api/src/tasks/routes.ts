import { Router } from 'express';
import { getAuth } from '../auth/middleware';
import { forbidden, notFound } from '../errors';
import type { InMemoryStore, TaskFilter } from '../store';
import type { AuthContext, Task } from '../types';
import { parse } from '../validate';
import { createTaskSchema, listQuerySchema, updateTaskSchema } from './schemas';

/** Admins see everything; members are scoped to their own tasks. */
function scopeFor(auth: AuthContext): TaskFilter {
  return auth.role === 'admin' ? {} : { ownerId: auth.userId };
}

/** Fine-grained authorization: a task may be changed by its owner or by an admin. */
function loadAuthorized(store: InMemoryStore, id: string, auth: AuthContext): Task {
  const task = store.getTask(id);
  if (!task) throw notFound('Task not found');
  if (auth.role !== 'admin' && task.ownerId !== auth.userId) throw forbidden();
  return task;
}

const isoToday = () => new Date().toISOString().slice(0, 10);

export function taskRoutes(store: InMemoryStore): Router {
  const router = Router();

  router.get('/', (req, res) => {
    const { status } = parse(listQuerySchema, req.query);
    res.json({ tasks: store.listTasks({ ...scopeFor(getAuth(req)), status }) });
  });

  // Declared before "/:id" so "summary" is never treated as an id.
  router.get('/summary', (req, res) => {
    const tasks = store.listTasks(scopeFor(getAuth(req)));
    const today = isoToday();
    const weekAhead = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
    const open = tasks.filter((t) => t.status !== 'done' && t.dueDate);
    res.json({
      total: tasks.length,
      byStatus: {
        todo: tasks.filter((t) => t.status === 'todo').length,
        in_progress: tasks.filter((t) => t.status === 'in_progress').length,
        done: tasks.filter((t) => t.status === 'done').length,
      },
      overdue: open.filter((t) => (t.dueDate as string) < today).length,
      dueThisWeek: open.filter((t) => (t.dueDate as string) >= today && (t.dueDate as string) <= weekAhead).length,
    });
  });

  router.post('/', (req, res) => {
    const auth = getAuth(req);
    const input = parse(createTaskSchema, req.body);
    res.status(201).json({ task: store.addTask({ ...input, ownerId: auth.userId }) });
  });

  router.patch('/:id', (req, res) => {
    const task = loadAuthorized(store, req.params.id, getAuth(req));
    const patch = parse(updateTaskSchema, req.body);
    res.json({ task: store.updateTask(task.id, patch) });
  });

  router.delete('/:id', (req, res) => {
    const task = loadAuthorized(store, req.params.id, getAuth(req));
    store.deleteTask(task.id);
    res.status(204).end();
  });

  return router;
}
