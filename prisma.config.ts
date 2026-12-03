import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'ts-node prisma/seed.ts',
  },
  datasource: {
    // Read lazily so `prisma generate` works without a database (e.g. Docker
    // build stage). Commands that touch the database fail fast if it is unset.
    url: process.env.DATABASE_URL ?? '',
  },
});
