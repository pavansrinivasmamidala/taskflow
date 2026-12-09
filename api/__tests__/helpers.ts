import { PGlite } from '@electric-sql/pglite';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../_src/app';
import type { ApiConfig } from '../_src/config';
import { DEV_JWT_SECRET, SEVEN_DAYS_MS } from '../_src/config';
import type { Db } from '../_src/store/db';
import { MemoryStore } from '../_src/store/memory-store';
import { PostgresStore } from '../_src/store/postgres-store';
import type { Store } from '../_src/store/store';

export const testConfig: ApiConfig = {
  jwtSecret: DEV_JWT_SECRET,
  production: false,
  sandboxTtlMs: SEVEN_DAYS_MS,
};

/** Real Postgres (compiled to WASM) so the SQL store is tested without a server. */
export function createPgliteDb(): Db {
  const pg = new PGlite();
  return {
    async query<T>(sql: string, params: unknown[] = []) {
      const res = await pg.query<T>(sql, params);
      return { rows: res.rows };
    },
    async exec(sql: string) {
      await pg.exec(sql);
    },
    transaction<T>(fn: Parameters<Db['transaction']>[0]) {
      return pg.transaction((tx) =>
        fn({
          async query<R>(sql: string, params: unknown[] = []) {
            const res = await tx.query<R>(sql, params);
            return { rows: res.rows };
          },
          async exec(sql: string) {
            await tx.exec(sql);
          },
        }),
      ) as Promise<T>;
    },
    async close() {
      await pg.close();
    },
  };
}

export const storeFactories: Array<[name: string, make: () => Store]> = [
  ['memory', () => new MemoryStore()],
  ['postgres (PGlite)', () => new PostgresStore(createPgliteDb())],
];

export interface Session {
  token: string;
  cookie: string;
  user: { id: string; role: string; name: string };
  sandbox: { id: string; expiresAt: string };
}

export async function login(app: Express, role: 'admin' | 'member', cookie?: string): Promise<Session> {
  const req = request(app).post('/api/auth/demo').send({ role });
  if (cookie) req.set('Cookie', cookie);
  const res = await req.expect(201);
  const setCookie = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
  return {
    token: res.body.token,
    cookie: setCookie.map((c) => c.split(';')[0]).join('; '),
    user: res.body.user,
    sandbox: res.body.sandbox,
  };
}

export function api(app: Express, session: Session) {
  const auth = (r: request.Test) => r.set('Authorization', `Bearer ${session.token}`);
  return {
    get: (url: string) => auth(request(app).get(url)),
    post: (url: string, body?: object) => auth(request(app).post(url)).send(body ?? {}),
    patch: (url: string, body: object) => auth(request(app).patch(url)).send(body),
    del: (url: string) => auth(request(app).delete(url)),
  };
}

export function makeApp(store: Store): Express {
  return createApp({ config: testConfig, store });
}
