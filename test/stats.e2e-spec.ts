import request from 'supertest';
import {
  fromDatabaseDate,
  getLocalDate,
  toDatabaseDate,
} from '../src/common/date/local-date';
import { GoalResponseDto } from '../src/goals/dto/goal-response.dto';
import { createTestContext, TestContext, TestUser } from './utils/test-app';

/** A fixed-offset zone where it is currently about noon, far from midnight. */
function middayTimezone(): string {
  const offset = 12 - new Date().getUTCHours();
  // `Etc/GMT` zones use inverted signs: `Etc/GMT-3` is UTC+3.
  return offset === 0
    ? 'UTC'
    : `Etc/GMT${offset > 0 ? '-' : '+'}${Math.abs(offset)}`;
}

describe('Stats (e2e)', () => {
  const timezone = middayTimezone();
  let context: TestContext;
  let owner: TestUser;
  let goalId: string;
  let path: string;

  const daysAgo = (days: number): string => {
    const date = toDatabaseDate(getLocalDate(new Date(), timezone));
    date.setUTCDate(date.getUTCDate() - days);
    return fromDatabaseDate(date);
  };

  beforeAll(async () => {
    context = await createTestContext();
  });

  beforeEach(async () => {
    owner = await context.createUser(timezone);
    const response = await owner
      .call('post', '/goals', { title: 'Read' })
      .expect(201);
    goalId = (response.body as GoalResponseDto).id;
    path = `/goals/${goalId}/stats`;
  });

  afterAll(async () => {
    await context.close();
  });

  it('returns zeros for a goal without check-ins', async () => {
    const response = await owner.call('get', path).expect(200);

    expect(response.body).toEqual({
      currentStreak: 0,
      longestStreak: 0,
      completionRate: 0,
      totalCheckIns: 0,
    });
  });

  it('calculates streaks from check-ins recorded out of order', async () => {
    for (const days of [1, 6, 0, 4, 7, 2, 5]) {
      await owner
        .call('post', `/goals/${goalId}/check-ins`, { date: daysAgo(days) })
        .expect(201);
    }

    const response = await owner.call('get', path).expect(200);

    expect(response.body).toEqual({
      currentStreak: 3,
      longestStreak: 4,
      completionRate: 87.5,
      totalCheckIns: 7,
    });
  });

  it('requires authentication', async () => {
    await request(context.app.getHttpServer()).get(path).expect(401);
  });

  it('rejects an id that is not a UUID', async () => {
    await owner.call('get', '/goals/not-a-uuid/stats').expect(400);
  });

  it("hides another user's stats", async () => {
    const intruder = await context.createUser();

    await intruder.call('get', path).expect(404);
  });
});
