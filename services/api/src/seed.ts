import bcrypt from 'bcryptjs';
import { InMemoryStore } from './store';

export const DEMO_PASSWORD = 'demo1234';

function daysFromNow(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Demo data so the app is usable on first run. Dates are relative so "overdue" always demos. */
export function createSeededStore(): InMemoryStore {
  const store = new InMemoryStore();
  const passwordHash = bcrypt.hashSync(DEMO_PASSWORD, 10);

  const admin = store.addUser({ email: 'admin@demo.dev', name: 'Ada Admin', role: 'admin', passwordHash });
  const member = store.addUser({ email: 'member@demo.dev', name: 'Maya Member', role: 'member', passwordHash });

  const memberTasks = [
    { title: 'Review pull request for checkout flow', status: 'in_progress', priority: 'high', dueDate: daysFromNow(1) },
    { title: 'Write unit tests for cart logic', status: 'todo', priority: 'medium', dueDate: daysFromNow(3) },
    { title: 'Update product page copy', status: 'done', priority: 'low', dueDate: daysFromNow(-2) },
    { title: 'Fix mobile nav overflow bug', status: 'todo', priority: 'high', dueDate: daysFromNow(-1) },
  ] as const;
  for (const t of memberTasks) store.addTask({ ...t, ownerId: member.id });

  const adminTasks = [
    { title: 'Plan Q1 roadmap', status: 'todo', priority: 'high', dueDate: daysFromNow(5) },
    { title: 'Audit user permissions', status: 'in_progress', priority: 'medium', dueDate: daysFromNow(2) },
  ] as const;
  for (const t of adminTasks) store.addTask({ ...t, ownerId: admin.id });

  return store;
}
