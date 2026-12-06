export type Role = 'admin' | 'member';
export type TaskStatus = 'todo' | 'in_progress' | 'done';
export type Priority = 'low' | 'medium' | 'high';

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
}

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

export interface NewTaskInput {
  title: string;
  priority: Priority;
  dueDate: string | null;
}

export type AgentStep =
  | { kind: 'thought'; text: string }
  | { kind: 'tool'; name: string; input: unknown; output: unknown; isError: boolean };

export interface AgentResponse {
  reply: string;
  steps: AgentStep[];
  stoppedEarly: boolean;
  provider: 'anthropic' | 'mock';
  model: string | null;
}

export interface AgentHealth {
  provider: 'anthropic' | 'mock';
  model: string | null;
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}
