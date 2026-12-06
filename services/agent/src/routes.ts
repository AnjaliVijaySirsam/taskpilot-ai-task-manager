import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { runAgent } from './agent';
import type { TaskApi } from './apiClient';
import type { AgentConfig } from './config';
import { HttpError } from './errors';
import { LLMError, type LLMProvider } from './llm/types';

const bodySchema = z.object({
  message: z.string().trim().min(1).max(2000),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().max(4000) }))
    .max(20)
    .default([]),
});

interface ChatDeps {
  config: AgentConfig;
  provider: LLMProvider;
  apiFactory: (token: string) => TaskApi;
}

export function chatRoutes({ config, provider, apiFactory }: ChatDeps): Router {
  const router = Router();

  // LLM calls cost money: limit per user (the route sits behind authenticate).
  const limiter = rateLimit({
    windowMs: 60_000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator: (req) => req.identity?.userId ?? 'anonymous',
  });

  router.post('/', limiter, async (req, res) => {
    const identity = req.identity;
    if (!identity) throw new HttpError(401, 'Authentication required');

    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(
        400,
        'Validation failed',
        parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      );
    }

    try {
      const result = await runAgent({
        provider,
        api: apiFactory(identity.token),
        message: parsed.data.message,
        history: parsed.data.history,
        maxSteps: config.maxSteps,
        user: { name: identity.name, role: identity.role },
      });
      res.json({ ...result, provider: provider.name, model: provider.model ?? null });
    } catch (err) {
      if (err instanceof LLMError) {
        // Details stay in the server log; the client gets a generic message.
        console.error('[agent] LLM request failed:', err.message, err.body?.slice(0, 500));
        throw new HttpError(502, 'The language model request failed. Please try again.');
      }
      throw err;
    }
  });

  return router;
}
