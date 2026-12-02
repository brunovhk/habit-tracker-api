/**
 * Pure streak engine: no framework, database or clock access. Every input is a
 * `YYYY-MM-DD` calendar day already resolved in the goal's timezone, so daylight
 * saving time cannot affect the arithmetic.
 */
import { toDatabaseDate } from '../common/date/local-date';

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

export interface StreakInput {
  /** Days with a check-in, in any order; repeats count once. */
  checkInDates: readonly string[];
  today: string;
  /** Day the goal was created. */
  createdDate: string;
}

export interface StreakStats {
  currentStreak: number;
  longestStreak: number;
  /** Percentage from 0 to 100, rounded to two decimals. */
  completionRate: number;
  totalCheckIns: number;
}

function toDayNumber(date: string): number {
  return toDatabaseDate(date).getTime() / MILLISECONDS_PER_DAY;
}

export function calculateStreakStats(input: StreakInput): StreakStats {
  const days = [...new Set(input.checkInDates.map(toDayNumber))].sort(
    (a, b) => a - b,
  );

  if (days.length === 0) {
    return {
      currentStreak: 0,
      longestStreak: 0,
      completionRate: 0,
      totalCheckIns: 0,
    };
  }

  let run = 0;
  let longestStreak = 0;
  days.forEach((day, index) => {
    run = index > 0 && day === days[index - 1] + 1 ? run + 1 : 1;
    longestStreak = Math.max(longestStreak, run);
  });

  const first = days[0];
  const last = days[days.length - 1];
  // A check-in can be ahead of "today" after the timezone moves westward.
  const reference = Math.max(toDayNumber(input.today), last);

  // A streak survives until a whole day passes without a check-in.
  const currentStreak = last >= reference - 1 ? run : 0;

  // The reference day only counts against the rate once it has a check-in.
  const start = Math.min(toDayNumber(input.createdDate), first);
  const end = last === reference ? reference : reference - 1;
  const trackedDays = end - start + 1;

  return {
    currentStreak,
    longestStreak,
    completionRate: Math.round((days.length / trackedDays) * 10_000) / 100,
    totalCheckIns: days.length,
  };
}
