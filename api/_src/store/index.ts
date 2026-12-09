import type { ApiConfig } from '../config';
import { createPgDb } from './db';
import { MemoryStore } from './memory-store';
import { PostgresStore } from './postgres-store';
import type { Store } from './store';

export function createStore(config: ApiConfig): Store {
  if (config.databaseUrl) return new PostgresStore(createPgDb(config.databaseUrl));
  if (config.production) {
    console.warn('[api] DATABASE_URL is not set: using the in-memory store. Demo edits will not persist.');
  }
  return new MemoryStore();
}
