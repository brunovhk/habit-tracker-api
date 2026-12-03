import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { getLocalDate, isCalendarDate } from '../src/common/date/local-date';
import { PrismaClient } from '../src/generated/prisma/client';
import { DEMO_EMAIL, DEMO_TIMEZONE, seedDatabase } from './seed-database';

function requireVariable(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} must be set (see .env.example)`);
  }
  return value;
}

async function main(): Promise<void> {
  const password = requireVariable('SEED_USER_PASSWORD');
  if (password.length < 8 || password.length > 128) {
    throw new Error('SEED_USER_PASSWORD must be 8 to 128 characters');
  }

  const anchorDate =
    process.env.SEED_ANCHOR_DATE || getLocalDate(new Date(), DEMO_TIMEZONE);
  if (!isCalendarDate(anchorDate)) {
    throw new Error('SEED_ANCHOR_DATE must be an existing YYYY-MM-DD date');
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg({
      connectionString: requireVariable('DATABASE_URL'),
    }),
  });

  try {
    await seedDatabase(prisma, { password, anchorDate });
    console.log(`Seeded ${DEMO_EMAIL} with history up to ${anchorDate}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
