import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AccessTokenResponseDto } from '../src/auth/dto/access-token-response.dto';
import { CheckInResponseDto } from '../src/check-ins/dto/check-in-response.dto';
import { GoalResponseDto } from '../src/goals/dto/goal-response.dto';
import { createTestContext, TestContext } from './utils/test-app';

describe('User journey (e2e)', () => {
  const email = `${randomUUID()}@journey.example.com`;
  let context: TestContext;

  beforeAll(async () => {
    context = await createTestContext();
  });

  afterAll(async () => {
    await context.prisma.user.deleteMany({ where: { email } });
    await context.close();
  });

  it('goes from registration to goal statistics', async () => {
    const server = context.app.getHttpServer();
    const credentials = { email, password: randomUUID() };

    await request(server).post('/auth/register').send(credentials).expect(201);
    const login = await request(server)
      .post('/auth/login')
      .send(credentials)
      .expect(200);
    const { accessToken } = login.body as AccessTokenResponseDto;
    const authorization = `Bearer ${accessToken}`;

    const created = await request(server)
      .post('/goals')
      .set('Authorization', authorization)
      .send({ title: 'Read' })
      .expect(201);
    const goalPath = `/goals/${(created.body as GoalResponseDto).id}`;

    for (const date of ['2025-03-01', '2025-03-02', '2025-04-10']) {
      await request(server)
        .post(`${goalPath}/check-ins`)
        .set('Authorization', authorization)
        .send({ date })
        .expect(201);
    }

    const march = await request(server)
      .get(`${goalPath}/check-ins?month=2025-03`)
      .set('Authorization', authorization)
      .expect(200);
    expect(
      (march.body as CheckInResponseDto[]).map((item) => item.date),
    ).toEqual(['2025-03-01', '2025-03-02']);

    const stats = await request(server)
      .get(`${goalPath}/stats`)
      .set('Authorization', authorization)
      .expect(200);
    expect(stats.body).toMatchObject({
      currentStreak: 0,
      longestStreak: 2,
      totalCheckIns: 3,
    });
  });
});
