import 'dotenv/config';
import { randomBytes } from 'node:crypto';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

if (!testDatabaseUrl) {
  throw new Error('TEST_DATABASE_URL must be set to run the E2E tests');
}

// E2E tests write data, so they never run against the development database.
process.env.DATABASE_URL = testDatabaseUrl;
process.env.NODE_ENV = 'test';
// Suites register many users from one address; the limit has its own spec.
process.env.AUTH_RATE_LIMIT = '100000';
process.env.JWT_SECRET = randomBytes(32).toString('hex');
