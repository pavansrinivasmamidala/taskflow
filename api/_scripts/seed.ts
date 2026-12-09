/**
 * Seeds a demo sandbox from the fixed seed and prints a summary.
 *   npm run db:seed                 -> prints what a new sandbox contains (no database needed)
 *   DATABASE_URL=... npm run db:seed -> also writes a sandbox to Postgres and verifies it
 * Visitors never need this: each one gets a sandbox seeded on their first sign-in.
 */
import { randomUUID } from 'node:crypto';
import { SEVEN_DAYS_MS } from '../_src/config';
import { buildSeed, SEED, toDateOnly } from '../_src/seed';
import { createPgDb } from '../_src/store/db';
import { PostgresStore } from '../_src/store/postgres-store';

async function main(): Promise<void> {
  const today = toDateOnly(new Date());
  const data = buildSeed(today);
  console.log(`Seed ${SEED} for ${today}:`);
  console.table({
    members: data.members.length,
    projects: data.projects.length,
    columns: data.columns.length,
    tasks: data.tasks.length,
    comments: data.comments.length,
  });
  const url = process.env['DATABASE_URL'] || process.env['POSTGRES_URL'];
  if (!url) return;
  const store = new PostgresStore(createPgDb(url));
  try {
    await store.init();
    const now = new Date();
    const id = process.env['SANDBOX_ID'] ?? randomUUID();
    await store.createSandbox(
      { id, createdAt: now.toISOString(), expiresAt: new Date(now.getTime() + SEVEN_DAYS_MS).toISOString() },
      data,
    );
    const tasks = await store.listTasks(id);
    console.log(`Seeded sandbox ${id} with ${tasks.length} tasks (expires in 7 days).`);
  } finally {
    await store.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
