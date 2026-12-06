import { request } from './http';
import type {
  AgentHealth,
  AgentResponse,
  ChatTurn,
  NewTaskInput,
  Summary,
  Task,
  TaskStatus,
  User,
} from './types';

const API_BASE: string = import.meta.env.VITE_API_URL ?? '/api';
const AGENT_BASE: string = import.meta.env.VITE_AGENT_URL ?? '/agent';

export type TaskPatch = Partial<Pick<Task, 'title' | 'priority' | 'dueDate'> & { status: TaskStatus }>;

/** Typed client for both backend services, bound to the current token. */
export function createApi(token: string | null) {
  const api = <T>(path: string, options: { method?: string; body?: unknown } = {}) =>
    request<T>(API_BASE, path, { ...options, token });

  return {
    login: (email: string, password: string) =>
      request<{ token: string; user: User }>(API_BASE, '/auth/login', { method: 'POST', body: { email, password } }),
    register: (name: string, email: string, password: string) =>
      request<{ token: string; user: User }>(API_BASE, '/auth/register', { method: 'POST', body: { name, email, password } }),
    me: () => api<{ user: User }>('/auth/me'),

    listTasks: () => api<{ tasks: Task[] }>('/tasks'),
    summary: () => api<Summary>('/tasks/summary'),
    createTask: (input: NewTaskInput) => api<{ task: Task }>('/tasks', { method: 'POST', body: input }),
    updateTask: (id: string, patch: TaskPatch) => api<{ task: Task }>(`/tasks/${id}`, { method: 'PATCH', body: patch }),
    deleteTask: (id: string) => api<null>(`/tasks/${id}`, { method: 'DELETE' }),
    listUsers: () => api<{ users: User[] }>('/users'),

    agentHealth: () => request<AgentHealth>(AGENT_BASE, '/health'),
    chat: (message: string, history: ChatTurn[]) =>
      request<AgentResponse>(AGENT_BASE, '/chat', { method: 'POST', body: { message, history }, token }),
  };
}

export type Api = ReturnType<typeof createApi>;
