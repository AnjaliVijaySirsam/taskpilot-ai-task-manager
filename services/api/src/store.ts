import { randomUUID } from 'node:crypto';
import type { Priority, PublicUser, Task, TaskStatus, User } from './types';

export interface NewTask {
  title: string;
  status: TaskStatus;
  priority: Priority;
  dueDate: string | null;
  ownerId: string;
}

export type TaskPatch = Partial<Pick<Task, 'title' | 'status' | 'priority' | 'dueDate'>>;

export interface TaskFilter {
  ownerId?: string;
  status?: TaskStatus;
}

/**
 * In-memory persistence. Every route goes through this class, so swapping in
 * Postgres/SQLite later means re-implementing these methods and nothing else.
 */
export class InMemoryStore {
  private users = new Map<string, User>();
  private tasks = new Map<string, Task>();

  addUser(input: Omit<User, 'id'>): User {
    const user: User = { ...input, email: input.email.toLowerCase(), id: randomUUID() };
    this.users.set(user.id, user);
    return user;
  }

  findUserByEmail(email: string): User | undefined {
    const wanted = email.toLowerCase();
    return [...this.users.values()].find((u) => u.email === wanted);
  }

  findUserById(id: string): User | undefined {
    return this.users.get(id);
  }

  listUsers(): PublicUser[] {
    return [...this.users.values()].map(({ passwordHash: _omit, ...publicUser }) => publicUser);
  }

  listTasks(filter: TaskFilter = {}): Task[] {
    return [...this.tasks.values()]
      .filter((t) => (filter.ownerId ? t.ownerId === filter.ownerId : true))
      .filter((t) => (filter.status ? t.status === filter.status : true))
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  getTask(id: string): Task | undefined {
    return this.tasks.get(id);
  }

  addTask(input: NewTask): Task {
    const now = new Date().toISOString();
    const task: Task = { ...input, id: randomUUID(), createdAt: now, updatedAt: now };
    this.tasks.set(task.id, task);
    return task;
  }

  updateTask(id: string, patch: TaskPatch): Task | undefined {
    const existing = this.tasks.get(id);
    if (!existing) return undefined;
    const updated: Task = { ...existing, ...patch, updatedAt: new Date().toISOString() };
    this.tasks.set(id, updated);
    return updated;
  }

  deleteTask(id: string): boolean {
    return this.tasks.delete(id);
  }
}
