import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { HttpTaskApi, type TaskApi } from './apiClient';
import { authenticate } from './auth';
import type { AgentConfig } from './config';
import { errorHandler, HttpError } from './errors';
import { createProvider } from './llm';
import type { LLMProvider } from './llm/types';
import { chatRoutes } from './routes';

export interface AgentDeps {
  provider?: LLMProvider;
  apiFactory?: (token: string) => TaskApi;
}

/** App factory (no listen). Dependencies are injectable so tests never touch a network or a real model. */
export function createAgentApp(config: AgentConfig, deps: AgentDeps = {}): Express {
  const provider = deps.provider ?? createProvider(config);
  const apiFactory = deps.apiFactory ?? ((token: string) => new HttpTaskApi(config.apiUrl, token));

  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: config.clientOrigin }));
  app.use(express.json({ limit: '50kb' }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'agent', provider: provider.name, model: provider.model ?? null });
  });

  app.use('/chat', authenticate(config), chatRoutes({ config, provider, apiFactory }));

  app.use((_req, _res, next) => next(new HttpError(404, 'Route not found')));
  app.use(errorHandler);
  return app;
}
