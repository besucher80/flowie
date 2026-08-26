import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.js';

const connectionString =
  process.env.DATABASE_URL ?? 'postgresql://n8nrebuild:devpassword@localhost:5433/n8nrebuild';

const client = postgres(connectionString);
export const db = drizzle(client, { schema });
