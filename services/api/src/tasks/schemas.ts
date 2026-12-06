import { z } from 'zod';

export const statusSchema = z.enum(['todo', 'in_progress', 'done']);
export const prioritySchema = z.enum(['low', 'medium', 'high']);
const dueDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

export const createTaskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  status: statusSchema.default('todo'),
  priority: prioritySchema.default('medium'),
  dueDate: dueDateSchema.nullable().default(null),
});

export const updateTaskSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    status: statusSchema,
    priority: prioritySchema,
    dueDate: dueDateSchema.nullable(),
  })
  .partial()
  .refine((patch) => Object.keys(patch).length > 0, 'Provide at least one field to update');

export const listQuerySchema = z.object({ status: statusSchema.optional() });
