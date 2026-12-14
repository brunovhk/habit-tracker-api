import * as argon2 from 'argon2';
import {
  fromDatabaseDate,
  toDatabaseDate,
} from '../src/common/date/local-date';
import { PrismaClient } from '../src/generated/prisma/client';

export const DEMO_EMAIL = 'demo@example.com';
export const DEMO_TIMEZONE = 'America/Sao_Paulo';

const DEMO_USER_ID = '00000000-0000-4000-8000-000000000001';
const HISTORY_DAYS = 150;

/** Inclusive range of "days before the anchor date". */
function daysBetween(from: number, to: number, step = 1): number[] {
  const days: number[] = [];
  for (let day = from; day <= to; day += step) {
    days.push(day);
  }
  return days;
}

/** A stable number in [0, 1) for a seed and a day, so the demo never changes between runs. */
function chance(seed: number, day: number): number {
  let hash = (Math.imul(seed, 374761393) + Math.imul(day, 668265263)) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177) >>> 0;
  return ((hash ^ (hash >>> 16)) >>> 0) / 2 ** 32;
}

/** Days in the range that were "done", each one with the given probability. */
function scatter(
  seed: number,
  from: number,
  to: number,
  rate: number,
): number[] {
  return daysBetween(from, to).filter((day) => chance(seed, day) < rate);
}

export interface DemoGoal {
  id: string;
  title: string;
  description: string | null;
  timezone: string | null;
  isArchived: boolean;
  /** How many days before the anchor date the goal was created. */
  createdDaysAgo: number;
  /** Days before the anchor date with a check-in, never older than `createdDaysAgo`. */
  checkInDaysAgo: number[];
  /** Optional notes by "days before the anchor date". */
  notes: Record<number, string>;
}

type GoalSpec = Omit<DemoGoal, 'id' | 'notes'> & {
  notes?: Record<number, string>;
};

function subtractDays(date: string, days: number): string {
  const result = toDatabaseDate(date);
  result.setUTCDate(result.getUTCDate() - days);
  return fromDatabaseDate(result);
}

function goalId(number: number): string {
  return `00000000-0000-4000-8000-0000000001${String(number).padStart(2, '0')}`;
}

function weekdayOf(anchorDate: string, daysAgo: number): number {
  return toDatabaseDate(subtractDays(anchorDate, daysAgo)).getUTCDay();
}

/**
 * The demo goals, built backwards from the anchor date. Each goal shows a different shape of
 * history (a long live streak, a recent break, a weekday habit, a brand-new goal, an empty one,
 * archived goals), so every screen of the app has something to show.
 */
export function buildDemoGoals(anchorDate: string): DemoGoal[] {
  const weekdays = (
    seed: number,
    from: number,
    to: number,
    rate: number,
  ): number[] =>
    scatter(seed, from, to, rate).filter((day) => {
      const weekday = weekdayOf(anchorDate, day);
      return weekday >= 1 && weekday <= 5;
    });
  const sundays = (
    seed: number,
    from: number,
    to: number,
    rate: number,
  ): number[] =>
    scatter(seed, from, to, rate).filter(
      (day) => weekdayOf(anchorDate, day) === 0,
    );

  const goals: GoalSpec[] = [
    {
      title: 'Read for 20 minutes',
      description: 'Any book counts.',
      timezone: null,
      isArchived: false,
      createdDaysAgo: 150,
      // A 12-day current streak, a 20-day record and a steady habit before it.
      checkInDaysAgo: [
        ...daysBetween(0, 11),
        ...daysBetween(14, 33),
        ...scatter(1, 35, 149, 0.8),
      ],
      notes: {
        0: 'Chapter 12, finally getting good.',
        6: 'Finished the second part.',
        19: 'Read on the train.',
        45: 'Started a new book.',
      },
    },
    {
      title: 'Morning run',
      description: 'At least 3 km.',
      timezone: null,
      isArchived: false,
      createdDaysAgo: 120,
      // Today is still pending, so the streak is alive from yesterday.
      checkInDaysAgo: [
        1,
        3,
        5,
        8,
        10,
        12,
        ...daysBetween(15, 19),
        ...scatter(2, 21, 119, 0.5),
      ],
      notes: { 1: '5 km, easy pace.', 15: 'Rainy, ran anyway.' },
    },
    {
      title: 'Drink 2 liters of water',
      description: 'Keep the bottle on the desk.',
      timezone: null,
      isArchived: false,
      createdDaysAgo: 150,
      // The longest live streak of the demo: 31 days.
      checkInDaysAgo: [...daysBetween(0, 30), ...scatter(4, 32, 149, 0.86)],
    },
    {
      title: 'Write in the journal',
      description: 'Three lines are enough.',
      timezone: null,
      isArchived: false,
      createdDaysAgo: 90,
      // The streak broke two days ago, so the current streak is 0.
      checkInDaysAgo: scatter(5, 2, 89, 0.7).filter((day) => day > 2),
    },
    {
      title: 'Practice Spanish',
      description: 'One lesson on weekdays.',
      timezone: 'America/New_York',
      isArchived: false,
      createdDaysAgo: 75,
      checkInDaysAgo: weekdays(6, 0, 74, 0.85),
    },
    {
      title: 'Stretch for 10 minutes',
      description: null,
      timezone: null,
      isArchived: false,
      createdDaysAgo: 14,
      // A recent goal with a short streak.
      checkInDaysAgo: [...daysBetween(0, 8), ...scatter(7, 10, 13, 0.7)],
    },
    {
      title: 'No sugar after dinner',
      description: 'Fruit is fine.',
      timezone: null,
      isArchived: false,
      createdDaysAgo: 2,
      // Created two days ago: the first streak.
      checkInDaysAgo: daysBetween(0, 2),
    },
    {
      title: 'Plan the week',
      description: 'Every Sunday evening.',
      timezone: null,
      isArchived: false,
      createdDaysAgo: 120,
      checkInDaysAgo: sundays(9, 0, 119, 0.9),
    },
    {
      title: 'Practice guitar',
      description: 'Not started yet.',
      timezone: null,
      isArchived: false,
      createdDaysAgo: 45,
      // A goal without any check-in, to show the empty state.
      checkInDaysAgo: [],
    },
    {
      title: 'Meditate',
      description: null,
      timezone: 'Europe/Lisbon',
      isArchived: true,
      createdDaysAgo: 100,
      checkInDaysAgo: [...daysBetween(30, 44), ...scatter(3, 45, 99, 0.7)],
    },
    {
      title: 'Cold showers',
      description: 'Tried it for a while.',
      timezone: null,
      isArchived: true,
      createdDaysAgo: 70,
      checkInDaysAgo: scatter(11, 40, 69, 0.6),
    },
  ];

  return goals.map((goal, index) => ({
    ...goal,
    id: goalId(index + 1),
    notes: goal.notes ?? {},
    checkInDaysAgo: [...new Set(goal.checkInDaysAgo)]
      .filter((day) => day >= 0 && day <= goal.createdDaysAgo)
      .sort((a, b) => a - b),
  }));
}

export interface SeedOptions {
  password: string;
  /** `YYYY-MM-DD` day that the demo history is built backwards from. */
  anchorDate: string;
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
  const noon = (daysAgo: number): Date =>
    new Date(`${subtractDays(anchorDate, daysAgo)}T12:00:00.000Z`);

  await prisma.$transaction([
    prisma.user.deleteMany({ where: { email: DEMO_EMAIL } }),
    prisma.user.create({
      data: {
        id: DEMO_USER_ID,
        email: DEMO_EMAIL,
        name: 'Demo User',
        timezone: DEMO_TIMEZONE,
        passwordHash,
        createdAt: noon(HISTORY_DAYS),
        goals: {
          create: buildDemoGoals(anchorDate).map(
            ({ checkInDaysAgo, notes, createdDaysAgo, ...goal }) => ({
              ...goal,
              createdAt: noon(createdDaysAgo),
              checkIns: {
                createMany: {
                  data: checkInDaysAgo.map((days) => ({
                    date: toDatabaseDate(subtractDays(anchorDate, days)),
                    note: notes[days] ?? null,
                    createdAt: noon(days),
                  })),
                },
              },
            }),
          ),
        },
      },
    }),
  ]);
}
