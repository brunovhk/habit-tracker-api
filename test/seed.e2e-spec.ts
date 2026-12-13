import { randomUUID } from 'node:crypto';
import request from 'supertest';
import {
  DEMO_EMAIL,
  DEMO_GOALS,
  DEMO_TIMEZONE,
  seedDatabase,
} from '../prisma/seed-database';
import { AccessTokenResponseDto } from '../src/auth/dto/access-token-response.dto';
import { getLocalDate } from '../src/common/date/local-date';
import { createTestContext, TestContext } from './utils/test-app';

describe('Database seed (e2e)', () => {
  const password = randomUUID();
  const anchorDate = getLocalDate(new Date(), DEMO_TIMEZONE);
  let context: TestContext;

  const snapshot = (): Promise<unknown> =>
    context.prisma.goal.findMany({
      where: { user: { email: DEMO_EMAIL } },
      orderBy: { id: 'asc' },
      select: {
        id: true,
        title: true,
        createdAt: true,
        checkIns: { orderBy: { date: 'asc' }, select: { date: true } },
      },
    });

  beforeAll(async () => {
    context = await createTestContext();
  });

  afterAll(async () => {
    await context.prisma.user.deleteMany({ where: { email: DEMO_EMAIL } });
    await context.close();
  });

  it('produces the same data when run twice', async () => {
    await seedDatabase(context.prisma, { password, anchorDate });
    const first = await snapshot();
    await seedDatabase(context.prisma, { password, anchorDate });

    await expect(snapshot()).resolves.toEqual(first);
    expect(first).toHaveLength(DEMO_GOALS.length);
  });

  it('creates an account that can log in and has live streaks', async () => {
    await seedDatabase(context.prisma, { password, anchorDate });
    const server = context.app.getHttpServer();
    const login = await request(server)
      .post('/auth/login')
      .send({ email: DEMO_EMAIL, password })
      .expect(200);
    const { accessToken } = login.body as AccessTokenResponseDto;

    const stats = await request(server)
      .get(`/goals/${DEMO_GOALS[0].id}/stats`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(stats.body).toMatchObject({
      currentStreak: 12,
      longestStreak: 20,
      totalCheckIns: DEMO_GOALS[0].checkInDaysAgo.length,
    });
  });
});
