import { calculateStreakStats, StreakStats } from './streak-calculator';

describe('calculateStreakStats', () => {
  const today = '2026-12-10';

  const calculate = (
    checkInDates: string[],
    createdDate = '2026-12-01',
  ): StreakStats => calculateStreakStats({ checkInDates, today, createdDate });

  it('returns zeros without check-ins', () => {
    const zeros = {
      currentStreak: 0,
      longestStreak: 0,
      completionRate: 0,
      totalCheckIns: 0,
    };

    expect(calculate([])).toEqual(zeros);
    expect(calculate([], today)).toEqual(zeros);
  });

  it.each([
    [['2026-12-10'], 1],
    [['2026-12-08', '2026-12-09', '2026-12-10'], 3],
    [['2026-12-08', '2026-12-09'], 2],
    [['2026-12-07', '2026-12-08'], 0],
  ])('counts the current streak of %j as %i', (dates, expected) => {
    expect(calculate(dates).currentStreak).toBe(expected);
  });

  it('resets after a skipped day and remembers the longest run', () => {
    const stats = calculate([
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-06',
      '2026-12-09',
      '2026-12-10',
    ]);

    expect(stats).toMatchObject({ currentStreak: 2, longestStreak: 4 });
  });

  it('ignores input order and repeated days', () => {
    const stats = calculate([
      '2026-12-10',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-08',
    ]);

    expect(stats).toMatchObject({
      currentStreak: 3,
      longestStreak: 3,
      totalCheckIns: 3,
    });
  });

  it.each([
    [['2026-11-30', '2026-12-01']],
    [['2025-12-31', '2026-01-01']],
    [['2028-02-28', '2028-02-29', '2028-03-01']],
    // Spans a daylight saving transition in several timezones.
    [['2026-03-07', '2026-03-08', '2026-03-09']],
  ])('keeps a streak across calendar boundaries %j', (dates) => {
    expect(calculate(dates).longestStreak).toBe(dates.length);
  });

  it('does not count a pending today against the completion rate', () => {
    const dates = ['2026-12-08', '2026-12-09'];

    expect(calculate(dates, '2026-12-08').completionRate).toBe(100);
  });

  it('counts missed days since the goal was created', () => {
    // Nine tracked days: Dec 1st to Dec 9th, today still pending.
    expect(calculate(['2026-12-09']).completionRate).toBe(11.11);
    // Ten tracked days once today is checked in.
    expect(calculate(['2026-12-10']).completionRate).toBe(10);
  });

  it('starts tracking at a check-in backdated before the creation', () => {
    const stats = calculate(['2026-12-07', '2026-12-10'], today);

    expect(stats.completionRate).toBe(50);
  });

  it('rounds the completion rate to two decimals', () => {
    expect(
      calculate(['2026-12-09', '2026-12-10'], '2026-12-08').completionRate,
    ).toBe(66.67);
  });

  it('handles a check-in ahead of today after a timezone change', () => {
    const stats = calculate(['2026-12-10', '2026-12-11'], today);

    expect(stats).toEqual({
      currentStreak: 2,
      longestStreak: 2,
      completionRate: 100,
      totalCheckIns: 2,
    });
  });
});
