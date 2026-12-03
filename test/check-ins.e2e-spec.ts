import request from 'supertest';
import { CheckInResponseDto } from '../src/check-ins/dto/check-in-response.dto';
import { getLocalDate } from '../src/common/date/local-date';
import { GoalResponseDto } from '../src/goals/dto/goal-response.dto';
import { createTestContext, TestContext, TestUser } from './utils/test-app';

describe('Check-ins (e2e)', () => {
  const timezone = 'Pacific/Kiritimati';
  let context: TestContext;
  let owner: TestUser;
  let goalId: string;
  let path: string;

  beforeAll(async () => {
    context = await createTestContext();
  });

  beforeEach(async () => {
    owner = await context.createUser(timezone);
    const response = await owner
      .call('post', '/goals', { title: 'Read' })
      .expect(201);
    goalId = (response.body as GoalResponseDto).id;
    path = `/goals/${goalId}/check-ins`;
  });

  afterAll(async () => {
    await context.close();
  });

  const listDates = async (month: string): Promise<string[]> => {
    const response = await owner
      .call('get', `${path}?month=${month}`)
      .expect(200);
    return (response.body as CheckInResponseDto[]).map((item) => item.date);
  };

  it('requires authentication', async () => {
    const server = context.app.getHttpServer();

    await request(server).post(path).send({}).expect(401);
    await request(server).get(`${path}?month=2026-01`).expect(401);
  });

  it("defaults to today in the owner's timezone", async () => {
    const before = getLocalDate(new Date(), timezone);
    const response = await owner
      .call('post', path, { note: 'Done' })
      .expect(201);
    const after = getLocalDate(new Date(), timezone);

    expect(response.body).toMatchObject({ goalId, note: 'Done' });
    expect([before, after]).toContain(
      (response.body as CheckInResponseDto).date,
    );
  });

  it('rejects a second check-in on the same day', async () => {
    await owner.call('post', path, { date: '2025-03-10' }).expect(201);
    await owner.call('post', path, { date: '2025-03-10' }).expect(409);
  });

  it('accepts only one of two concurrent check-ins', async () => {
    const responses = await Promise.all([
      owner.call('post', path, { date: '2025-03-11' }),
      owner.call('post', path, { date: '2025-03-11' }),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([
      201, 409,
    ]);
  });

  it('filters by month, ordered by date', async () => {
    for (const date of [
      '2025-03-01',
      '2025-01-31',
      '2025-02-28',
      '2025-02-01',
    ]) {
      await owner.call('post', path, { date }).expect(201);
    }

    await expect(listDates('2025-02')).resolves.toEqual([
      '2025-02-01',
      '2025-02-28',
    ]);
    await expect(listDates('2024-02')).resolves.toEqual([]);
    await expect(listDates('9999-12')).resolves.toEqual([]);
  });

  it.each([
    { date: '2999-01-01' },
    { date: '2025-02-30' },
    { date: '2025-02-01T10:00:00Z' },
    { date: null },
    { note: 'x'.repeat(501) },
    { goalId: 'other' },
  ])('rejects an invalid check-in %j', async (body) => {
    await owner.call('post', path, body).expect(400);
  });

  it.each([
    '',
    '?month=2025-13',
    '?month=2025-1',
    '?month=2025-01&month=2025-02',
    '?month=2025-01&extra=1',
  ])('rejects the query "%s"', async (query) => {
    await owner.call('get', `${path}${query}`).expect(400);
  });

  it('rejects check-ins on an archived goal but keeps it readable', async () => {
    await owner
      .call('patch', `/goals/${goalId}`, { isArchived: true })
      .expect(200);

    await owner.call('post', path, {}).expect(409);
    await expect(listDates('2025-01')).resolves.toEqual([]);
  });

  it("hides another user's check-ins", async () => {
    const intruder = await context.createUser();

    await intruder.call('post', path, { date: '2025-01-01' }).expect(404);
    await intruder.call('get', `${path}?month=2025-01`).expect(404);
    await expect(listDates('2025-01')).resolves.toEqual([]);
  });

  it('deletes one check-in and updates the statistics', async () => {
    for (const date of ['2025-01-01', '2025-01-02']) {
      await owner.call('post', path, { date }).expect(201);
    }

    await owner.call('delete', `${path}/2025-01-02`).expect(204);
    await owner.call('delete', `${path}/2025-01-02`).expect(404);

    await expect(listDates('2025-01')).resolves.toEqual(['2025-01-01']);
    const stats = await owner.call('get', `/goals/${goalId}/stats`).expect(200);
    expect(stats.body).toMatchObject({ longestStreak: 1, totalCheckIns: 1 });
  });

  it('rejects deleting an invalid date', async () => {
    await owner.call('delete', `${path}/2025-02-30`).expect(400);
    await owner.call('delete', `${path}/today`).expect(400);
  });

  it("cannot delete another user's check-in", async () => {
    const intruder = await context.createUser();
    await owner.call('post', path, { date: '2025-01-01' }).expect(201);

    await intruder.call('delete', `${path}/2025-01-01`).expect(404);
    await request(context.app.getHttpServer())
      .delete(`${path}/2025-01-01`)
      .expect(401);
    await expect(listDates('2025-01')).resolves.toEqual(['2025-01-01']);
  });

  it('deletes check-ins together with the goal', async () => {
    await owner.call('post', path, { date: '2025-01-01' }).expect(201);

    await owner.call('delete', `/goals/${goalId}`).expect(204);

    await expect(
      context.prisma.checkIn.count({ where: { goalId } }),
    ).resolves.toBe(0);
  });
});
