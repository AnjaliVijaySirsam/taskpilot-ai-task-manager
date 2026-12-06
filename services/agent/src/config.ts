export interface AgentConfig {
  port: number;
  jwtSecret: string;
  apiUrl: string;
  clientOrigin: string;
  anthropicApiKey: string | undefined;
  model: string;
  forceMock: boolean;
  maxSteps: number;
}

export function loadAgentConfig(env: NodeJS.ProcessEnv = process.env): AgentConfig {
  if (!env.JWT_SECRET && env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set when NODE_ENV=production');
  }
  return {
    port: Number(env.AGENT_PORT ?? 4001),
    jwtSecret: env.JWT_SECRET ?? 'dev-only-secret-change-me',
    apiUrl: (env.API_URL ?? 'http://localhost:4000').replace(/\/$/, ''),
    clientOrigin: env.CLIENT_ORIGIN ?? 'http://localhost:5173',
    anthropicApiKey: env.ANTHROPIC_API_KEY?.trim() || undefined,
    model: env.ANTHROPIC_MODEL?.trim() || 'claude-sonnet-5-5',
    forceMock: env.LLM_PROVIDER === 'mock',
    maxSteps: Number(env.AGENT_MAX_STEPS ?? 6),
  };
}
