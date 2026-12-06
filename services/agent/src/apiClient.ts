import type { Priority, Summary, Task, TaskStatus } from './types';

export class TaskApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'TaskApiError';
  }
}

export interface NewTaskInput {
  title: string;
  priority?: Priority;
  dueDate?: string | null;
}

export type TaskPatchInput = Partial<{ title: string; status: TaskStatus; priority: Priority; dueDate: string | null }>;

/** The only surface the agent's tools can touch. Narrow on purpose: no delete, no user management. */
export interface TaskApi {
  listTasks(status?: TaskStatus): Promise<Task[]>;
  createTask(input: NewTaskInput): Promise<Task>;
  updateTask(id: string, patch: TaskPatchInput): Promise<Task>;
  getSummary(): Promise<Summary>;
}

/** Talks to the API service over HTTP using the *caller's* JWT, so the API's RBAC applies to the agent. */
export class HttpTaskApi implements TaskApi {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
  ) {}

  private async request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${this.token}`,
          ...(body !== undefined && { 'content-type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new TaskApiError('The tasks service is unreachable', 503);
    }
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) {
      const message = typeof data?.error === 'string' ? data.error : `Tasks service returned HTTP ${res.status}`;
      throw new TaskApiError(message, res.status);
    }
    return data as T;
  }

  async listTasks(status?: TaskStatus): Promise<Task[]> {
    const query = status ? `?status=${encodeURIComponent(status)}` : '';
    return (await this.request<{ tasks: Task[] }>(`/tasks${query}`)).tasks;
  }

  async createTask(input: NewTaskInput): Promise<Task> {
    return (await this.request<{ task: Task }>('/tasks', 'POST', input)).task;
  }

  async updateTask(id: string, patch: TaskPatchInput): Promise<Task> {
    return (await this.request<{ task: Task }>(`/tasks/${encodeURIComponent(id)}`, 'PATCH', patch)).task;
  }

  getSummary(): Promise<Summary> {
    return this.request<Summary>('/tasks/summary');
  }
}
