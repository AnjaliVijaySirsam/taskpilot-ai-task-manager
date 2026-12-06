export interface ApiConfig {
  port: number;
  jwtSecret: string;
  jwtExpiresIn: string;
  clientOrigin: string;
  usingDefaultSecret: boolean;
}

export function loadApiConfig(env: NodeJS.ProcessEnv = process.env): ApiConfig {
  if (!env.JWT_SECRET && env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET must be set when NODE_ENV=production');
  }
  return {
    port: Number(env.API_PORT ?? 4000),
    jwtSecret: env.JWT_SECRET ?? 'dev-only-secret-change-me',
    jwtExpiresIn: env.JWT_EXPIRES_IN ?? '1h',
    clientOrigin: env.CLIENT_ORIGIN ?? 'http://localhost:5173',
    usingDefaultSecret: !env.JWT_SECRET,
  };
}
