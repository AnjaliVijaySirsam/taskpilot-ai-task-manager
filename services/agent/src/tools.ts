import { z } from 'zod';
import { TaskApiError, type TaskApi } from './apiClient';
import type { ToolDefinition } from './llm/types';

const status = z.enum(['todo', 'in_progress', 'done']);
const priority = z.enum(['low', 'medium', 'high']);
const dueDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

/** Runtime validation of model-produced arguments: the model is untrusted input like any other. */
const schemas = {
  list_tasks: z.object({ status: status.optional() }),
  create_task: z.object({
    title: z.string().trim().min(1).max(200),
    priority: priority.optional(),
    dueDate: dueDate.nullable().optional(),
  }),
  update_task: z
    .object({
      id: z.string().min(1),
      title: z.string().trim().min(1).max(200).optional(),
      status: status.optional(),
      priority: priority.optional(),
      dueDate: dueDate.nullable().optional(),
    })
    .refine((v) => Object.keys(v).some((k) => k !== 'id'), 'Provide at least one field to change'),
  get_summary: z.object({}),
};

/** What the model sees. Note what is absent: there is deliberately no delete tool. */
export const toolDefinitions: ToolDefinition[] = [
  {
    name: 'list_tasks',
    description: "List the signed-in user's tasks (id, title, status, priority, dueDate). Optionally filter by status.",
    input_schema: {
      type: 'object',
      properties: { status: { type: 'string', enum: ['todo', 'in_progress', 'done'] } },
    },
  },
  {
    name: 'create_task',
    description: 'Create a new task owned by the signed-in user.',
    input_schema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'Short task title' },
        priority: { type: 'string', enum: ['low', 'medium', 'high'] },
        dueDate: { type: 'string', description: 'Due date as YYYY-MM-DD' },
      },
      required: ['title'],
    },
  },
  {
    name: 'update_task',
    description: 'Change the title, status, priority or due date of an existing task. Use an id from list_tasks.',
    input_schema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Task id from list_tasks' },
        title: { type: 'string' },
        status: { type: 'string', enum: ['todo', 'in_progress', 'done'] },
        priority: { type: 'string', enum: ['low', 'medium', 'high'] },
        dueDate: { type: 'string', description: 'YYYY-MM-DD' },
      },
      required: ['id'],
    },
  },
  {
    name: 'get_summary',
    description: 'Counts of tasks by status plus how many are overdue or due in the next 7 days.',
    input_schema: { type: 'object', properties: {} },
  },
];

export interface ToolOutcome {
  content: string;
  isError: boolean;
}

const MAX_OUTPUT_CHARS = 8_000;
const ok = (data: unknown): ToolOutcome => ({ content: JSON.stringify(data).slice(0, MAX_OUTPUT_CHARS), isError: false });
const fail = (error: string): ToolOutcome => ({ content: JSON.stringify({ error }), isError: true });

/**
 * Runs one tool call. Never throws for expected failures (bad arguments, 403/404 from the API):
 * those become `is_error` tool results so the model can read them and recover or explain.
 */
export async function executeTool(name: string, rawInput: unknown, api: TaskApi): Promise<ToolOutcome> {
  try {
    switch (name) {
      case 'list_tasks': {
        const { status } = schemas.list_tasks.parse(rawInput ?? {});
        const tasks = await api.listTasks(status);
        return ok({ count: tasks.length, tasks });
      }
      case 'create_task': {
        return ok({ task: await api.createTask(schemas.create_task.parse(rawInput)) });
      }
      case 'update_task': {
        const { id, ...patch } = schemas.update_task.parse(rawInput);
        return ok({ task: await api.updateTask(id, patch) });
      }
      case 'get_summary': {
        schemas.get_summary.parse(rawInput ?? {});
        return ok(await api.getSummary());
      }
      default:
        return fail(`Unknown tool: ${name}`);
    }
  } catch (err) {
    if (err instanceof z.ZodError) {
      return fail(`Invalid arguments: ${err.issues.map((i) => `${i.path.join('.') || 'input'}: ${i.message}`).join('; ')}`);
    }
    if (err instanceof TaskApiError) return fail(err.message);
    console.error(`[agent] tool "${name}" crashed:`, err);
    return fail('The tool failed unexpectedly.');
  }
}
