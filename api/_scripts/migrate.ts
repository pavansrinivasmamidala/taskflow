/**
 * Applies pending migrations to DATABASE_URL.
 *   DATABASE_URL=postgres://... npm run db:migrate
 * The API also runs this lazily on its first request, so this script is optional in production.
 */
import { createPgDb, migrate } from '../_src/store/db';

async function main(): Promise<void> {
  const url = process.env['DATABASE_URL'] || process.env['POSTGRES_URL'];
  if (!url) {
    console.log('DATABASE_URL is not set: nothing to migrate (the in-memory store needs no schema).');
    return;
  }
  const db = createPgDb(url);
  try {
    const applied = await migrate(db, (m) => console.log(m));
    console.log(applied.length ? `Applied ${applied.length} migration(s).` : 'Database is up to date.');
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
