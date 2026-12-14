import { randomUUID } from 'node:crypto';
import request from 'supertest';
import {
  buildDemoGoals,
  DEMO_EMAIL,
  DEMO_TIMEZONE,
  seedDatabase,
} from '../prisma/seed-database';
import { AccessTokenResponseDto } from '../src/auth/dto/access-token-response.dto';
import { GoalStatsResponseDto } from '../src/stats/dto/goal-stats-response.dto';
import { getLocalDate } from '../src/common/date/local-date';
import { createTestContext, TestContext } from './utils/test-app';

describe('Database seed (e2e)', () => {
  const password = randomUUID();
  const anchorDate = getLocalDate(new Date(), DEMO_TIMEZONE);
  const goals = buildDemoGoals(anchorDate);
  let context: TestContext;

  const snapshot = (): Promise<unknown> =>
    context.prisma.goal.findMany({
      where: { user: { email: DEMO_EMAIL } },
      orderBy: { id: 'asc' },
      select: {
        id: true,
        title: true,
        createdAt: true,
        checkIns: {
          orderBy: { date: 'asc' },
          select: { date: true, note: true },
        },
      },
    });

  beforeAll(async () => {
    context = await createTestContext();
  });

  afterAll(async () => {
    await context.prisma.user.deleteMany({ where: { email: DEMO_EMAIL } });
    await context.close();
  });

  it('builds the same goals for the same anchor date', () => {
    expect(buildDemoGoals(anchorDate)).toEqual(goals);
  });

  it('gives every goal a different, plausible history', () => {
    expect(goals.length).toBeGreaterThanOrEqual(10);
    expect(goals.filter((goal) => goal.isArchived).length).toBeGreaterThan(0);
    expect(goals.some((goal) => goal.checkInDaysAgo.length === 0)).toBe(true);
    expect(new Set(goals.map((goal) => goal.id)).size).toBe(goals.length);
    for (const goal of goals) {
      expect(
        goal.checkInDaysAgo.every((day) => day <= goal.createdDaysAgo),
      ).toBe(true);
    }
    const total = goals.reduce(
      (sum, goal) => sum + goal.checkInDaysAgo.length,
      0,
    );
    expect(total).toBeGreaterThan(400);
  });

  it('produces the same data when run twice', async () => {
    await seedDatabase(context.prisma, { password, anchorDate });
    const first = await snapshot();
    await seedDatabase(context.prisma, { password, anchorDate });

    await expect(snapshot()).resolves.toEqual(first);
    expect(first).toHaveLength(goals.length);
  });

  it('creates an account that can log in, with streaks in every state', async () => {
    await seedDatabase(context.prisma, { password, anchorDate });
    const server = context.app.getHttpServer();
    const login = await request(server)
      .post('/auth/login')
      .send({ email: DEMO_EMAIL, password })
      .expect(200);
    const { accessToken } = login.body as AccessTokenResponseDto;

    const statsOf = async (title: string): Promise<GoalStatsResponseDto> => {
      const goal = goals.find((item) => item.title === title);
      const response = await request(server)
        .get(`/goals/${goal?.id}/stats`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);
      return response.body as GoalStatsResponseDto;
    };

    const read = await statsOf('Read for 20 minutes');
    expect(read.currentStreak).toBe(12);
    expect(read.longestStreak).toBeGreaterThanOrEqual(20);
    expect(read.totalCheckIns).toBe(goals[0]?.checkInDaysAgo.length);

    // Alive from yesterday, with today still pending.
    await expect(statsOf('Morning run')).resolves.toMatchObject({
      currentStreak: 1,
    });
    await expect(statsOf('Drink 2 liters of water')).resolves.toMatchObject({
      currentStreak: 31,
    });
    await expect(statsOf('Write in the journal')).resolves.toMatchObject({
      currentStreak: 0,
    });
    await expect(statsOf('No sugar after dinner')).resolves.toMatchObject({
      currentStreak: 3,
      totalCheckIns: 3,
    });
    await expect(statsOf('Practice guitar')).resolves.toMatchObject({
      currentStreak: 0,
      totalCheckIns: 0,
    });
  });
});
