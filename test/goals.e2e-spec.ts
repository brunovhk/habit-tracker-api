import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { GoalResponseDto } from '../src/goals/dto/goal-response.dto';
import { createTestContext, TestContext, TestUser } from './utils/test-app';

describe('Goals (e2e)', () => {
  let context: TestContext;
  let owner: TestUser;
  let intruder: TestUser;

  const createGoal = async (
    user: TestUser,
    body: object = { title: 'Read' },
  ): Promise<GoalResponseDto> => {
    const response = await user.call('post', '/goals', body).expect(201);
    return response.body as GoalResponseDto;
  };

  beforeAll(async () => {
    context = await createTestContext();
  });

  beforeEach(async () => {
    owner = await context.createUser('America/Sao_Paulo');
    intruder = await context.createUser();
  });

  afterAll(async () => {
    await context.close();
  });

  it('requires authentication', async () => {
    const server = context.app.getHttpServer();

    await request(server).get('/goals').expect(401);
    await request(server).post('/goals').send({ title: 'Read' }).expect(401);
  });

  it('creates, reads, updates and deletes a goal', async () => {
    const goal = await createGoal(owner, {
      title: '  Read  ',
      description: 'Books',
      timezone: 'Europe/Lisbon',
    });
    expect(goal).toMatchObject({
      title: 'Read',
      description: 'Books',
      timezone: 'Europe/Lisbon',
      isArchived: false,
    });
    expect(goal).not.toHaveProperty('userId');

    await owner.call('get', `/goals/${goal.id}`).expect(200);

    const updated = await owner
      .call('patch', `/goals/${goal.id}`, {
        description: null,
        timezone: null,
        isArchived: true,
      })
      .expect(200);
    expect(updated.body).toMatchObject({
      title: 'Read',
      description: null,
      timezone: null,
      isArchived: true,
    });

    await owner.call('delete', `/goals/${goal.id}`).expect(204);
    await owner.call('get', `/goals/${goal.id}`).expect(404);
  });

  it('lists goals newest first and filters by archive state', async () => {
    const older = await createGoal(owner, { title: 'Older' });
    const newer = await createGoal(owner, { title: 'Newer' });
    await owner
      .call('patch', `/goals/${older.id}`, { isArchived: true })
      .expect(200);

    const ids = async (query: string): Promise<string[]> => {
      const response = await owner.call('get', `/goals${query}`).expect(200);
      return (response.body as GoalResponseDto[]).map((goal) => goal.id);
    };

    await expect(ids('')).resolves.toEqual([newer.id, older.id]);
    await expect(ids('?archived=true')).resolves.toEqual([older.id]);
    await expect(ids('?archived=false')).resolves.toEqual([newer.id]);
    await owner.call('get', '/goals?archived=yes').expect(400);
    await owner.call('get', '/goals?unknown=1').expect(400);
  });

  it.each([
    {},
    { title: '   ' },
    { title: 'x'.repeat(121) },
    { title: 'Read', timezone: 'Mars/Olympus' },
    { title: 'Read', description: null },
    { title: 'Read', userId: randomUUID() },
  ])('rejects an invalid new goal %j', async (body) => {
    await owner.call('post', '/goals', body).expect(400);
  });

  it.each([
    { title: null },
    { title: '' },
    { isArchived: null },
    { isArchived: 'true' },
    { userId: randomUUID() },
  ])('rejects an invalid update %j', async (body) => {
    const goal = await createGoal(owner);

    await owner.call('patch', `/goals/${goal.id}`, body).expect(400);
  });

  it('rejects an id that is not a UUID', async () => {
    await owner.call('get', '/goals/not-a-uuid').expect(400);
  });

  it("hides another user's goals", async () => {
    const goal = await createGoal(owner);
    const path = `/goals/${goal.id}`;

    const list = await intruder.call('get', '/goals').expect(200);
    expect(list.body).toEqual([]);
    await intruder.call('get', path).expect(404);
    await intruder.call('patch', path, { title: 'Stolen' }).expect(404);
    await intruder.call('delete', path).expect(404);

    const untouched = await owner.call('get', path).expect(200);
    expect(untouched.body).toMatchObject({ title: 'Read' });
  });
});
