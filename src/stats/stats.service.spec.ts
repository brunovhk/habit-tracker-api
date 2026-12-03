import { randomUUID } from 'node:crypto';
import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { GoalsService, OwnedGoal } from '../goals/goals.service';
import { PrismaService } from '../prisma/prisma.service';
import { StatsService } from './stats.service';

describe('StatsService', () => {
  const userId = randomUUID();
  const goalId = randomUUID();
  const prisma = { checkIn: { findMany: jest.fn() } };
  const goalsService = { findOwned: jest.fn() };
  let service: StatsService;

  const goal = (effectiveTimezone: string): OwnedGoal => ({
    id: goalId,
    isArchived: false,
    effectiveTimezone,
    createdAt: new Date('2026-12-01T12:00:00Z'),
  });

  beforeEach(async () => {
    jest.resetAllMocks();
    // Already Dec 4th in UTC, still Dec 3rd in Sao Paulo.
    jest.useFakeTimers({ now: new Date('2026-12-04T01:00:00Z') });
    prisma.checkIn.findMany.mockResolvedValue([
      { date: new Date('2026-12-01T00:00:00Z') },
      { date: new Date('2026-12-02T00:00:00Z') },
    ]);

    const moduleRef = await Test.createTestingModule({
      providers: [
        StatsService,
        { provide: PrismaService, useValue: prisma },
        { provide: GoalsService, useValue: goalsService },
      ],
    }).compile();
    service = moduleRef.get(StatsService);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it.each([
    ['America/Sao_Paulo', 2, 100],
    ['UTC', 0, 66.67],
  ])(
    'resolves today in %s',
    async (timezone, currentStreak, completionRate) => {
      goalsService.findOwned.mockResolvedValue(goal(timezone));

      await expect(service.getGoalStats(userId, goalId)).resolves.toEqual({
        currentStreak,
        longestStreak: 2,
        completionRate,
        totalCheckIns: 2,
      });
      expect(goalsService.findOwned).toHaveBeenCalledWith(userId, goalId);
    },
  );

  it.each([
    ['2026-12-04T02:59:59.999Z', 2],
    ['2026-12-04T03:00:00.000Z', 0],
  ])('ends a streak at local midnight (%s)', async (now, currentStreak) => {
    jest.setSystemTime(new Date(now));
    goalsService.findOwned.mockResolvedValue(goal('America/Sao_Paulo'));

    await expect(service.getGoalStats(userId, goalId)).resolves.toMatchObject({
      currentStreak,
    });
  });

  it('does not read check-ins of a goal the user cannot see', async () => {
    goalsService.findOwned.mockRejectedValue(new NotFoundException());

    await expect(service.getGoalStats(userId, goalId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.checkIn.findMany).not.toHaveBeenCalled();
  });
});
