// Mirrors the API's task shape. In a larger codebase this would live in a shared package
// (or be generated from an OpenAPI spec); it is duplicated here to keep the services independent.
export type TaskStatus = 'todo' | 'in_progress' | 'done';
export type Priority = 'low' | 'medium' | 'high';

export interface Task {
  id: string;
  title: string;
  status: TaskStatus;
  priority: Priority;
  dueDate: string | null;
  ownerId: string;
  createdAt: string;
  updatedAt: string;
}

export interface Summary {
  total: number;
  byStatus: Record<TaskStatus, number>;
  overdue: number;
  dueThisWeek: number;
}

export interface AuthIdentity {
  userId: string;
  role: 'admin' | 'member';
  name: string;
  /** The caller's own JWT, forwarded to the API so the API enforces authorization. */
  token: string;
}

declare global {
  namespace Express {
    interface Request {
      identity?: AuthIdentity;
    }
  }
}
