export interface ApiConfig {
  /** Postgres connection string; when absent the in-memory store is used. */
  databaseUrl?: string;
  /** Secret for signing JWTs. Required in production. */
  jwtSecret?: string;
  production: boolean;
  /** Lifetime of a demo sandbox (and of its JWT). */
  sandboxTtlMs: number;
}

export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/** Used only outside production so local dev and CI need no setup. */
export const DEV_JWT_SECRET = 'taskflow-local-dev-secret-not-for-production';

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ApiConfig {
  const production = env['VERCEL_ENV'] === 'production' || env['NODE_ENV'] === 'production';
  return {
    databaseUrl: env['DATABASE_URL'] || env['POSTGRES_URL'] || undefined,
    jwtSecret: env['JWT_SECRET'] || (production ? undefined : DEV_JWT_SECRET),
    production,
    sandboxTtlMs: SEVEN_DAYS_MS,
  };
}
