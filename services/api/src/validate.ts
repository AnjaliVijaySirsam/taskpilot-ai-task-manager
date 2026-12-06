import { z, type ZodType } from 'zod';
import { badRequest } from './errors';

/** Parse untrusted input with a zod schema; throws a 400 HttpError with field-level details. */
export function parse<S extends ZodType>(schema: S, data: unknown): z.infer<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw badRequest(
      'Validation failed',
      result.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    );
  }
  return result.data;
}
