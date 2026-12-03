import * as argon2 from 'argon2';
import {
  fromDatabaseDate,
  toDatabaseDate,
} from '../src/common/date/local-date';
import { PrismaClient } from '../src/generated/prisma/client';

export const DEMO_EMAIL = 'demo@example.com';
export const DEMO_TIMEZONE = 'America/Sao_Paulo';

const DEMO_USER_ID = '00000000-0000-4000-8000-000000000001';
const GOAL_CREATED_DAYS_AGO = 60;

/** Inclusive range of "days before the anchor date". */
function daysBetween(from: number, to: number, step = 1): number[] {
  const days: number[] = [];
  for (let day = from; day <= to; day += step) {
    days.push(day);
  }
  return days;
}

export const DEMO_GOALS = [
  {
    id: '00000000-0000-4000-8000-000000000101',
    title: 'Read for 20 minutes',
    description: 'Any book counts.',
    timezone: null,
    isArchived: false,
    // A 12-day current streak, a 20-day record and an irregular start.
    checkInDaysAgo: [
      ...daysBetween(0, 11),
      ...daysBetween(14, 33),
      ...daysBetween(36, 58, 2),
    ],
  },
  {
    id: '00000000-0000-4000-8000-000000000102',
    title: 'Morning run',
    description: 'At least 3 km.',
    timezone: null,
    isArchived: false,
    // Today is still pending, so the streak is alive from yesterday.
    checkInDaysAgo: [1, 3, 5, 8, 10, 12, ...daysBetween(15, 19)],
  },
  {
    id: '00000000-0000-4000-8000-000000000103',
    title: 'Meditate',
    description: null,
    timezone: 'Europe/Lisbon',
    isArchived: true,
    checkInDaysAgo: daysBetween(30, 44),
  },
] as const;

export interface SeedOptions {
  password: string;
  /** `YYYY-MM-DD` day that the demo history is built backwards from. */
  anchorDate: string;
}

function subtractDays(date: string, days: number): string {
  const result = toDatabaseDate(date);
  result.setUTCDate(result.getUTCDate() - days);
  return fromDatabaseDate(result);
}

/**
 * Recreates the demo account and its history. The same anchor date always
 * produces the same rows, and no other user is touched.
 */
export async function seedDatabase(
  prisma: PrismaClient,
  { password, anchorDate }: SeedOptions,
): Promise<void> {
  const passwordHash = await argon2.hash(password);
  const createdAt = new Date(
    `${subtractDays(anchorDate, GOAL_CREATED_DAYS_AGO)}T12:00:00.000Z`,
  );

  await prisma.$transaction([
    prisma.user.deleteMany({ where: { email: DEMO_EMAIL } }),
    prisma.user.create({
      data: {
        id: DEMO_USER_ID,
        email: DEMO_EMAIL,
        name: 'Demo User',
        timezone: DEMO_TIMEZONE,
        passwordHash,
        createdAt,
        goals: {
          create: DEMO_GOALS.map(({ checkInDaysAgo, ...goal }) => ({
            ...goal,
            createdAt,
            checkIns: {
              create: checkInDaysAgo.map((days) => ({
                date: toDatabaseDate(subtractDays(anchorDate, days)),
              })),
            },
          })),
        },
      },
    }),
  ]);
}
