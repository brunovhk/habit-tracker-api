import { randomUUID } from 'node:crypto';
import { NotFoundException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { GoalsService } from './goals.service';

describe('GoalsService', () => {
  const userId = randomUUID();
  const goalId = randomUUID();
  const prisma = {
    goal: {
      create: jest.fn(),
      findMany: jest.fn(),
      findFirst: jest.fn(),
      update: jest.fn(),
      deleteMany: jest.fn(),
    },
  };
  let service: GoalsService;

  beforeEach(async () => {
    jest.resetAllMocks();
    const moduleRef = await Test.createTestingModule({
      providers: [GoalsService, { provide: PrismaService, useValue: prisma }],
    }).compile();
    service = moduleRef.get(GoalsService);
  });

  it('creates a goal owned by the user', async () => {
    await service.create(userId, { title: 'Read' });

    expect(prisma.goal.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ userId, title: 'Read' }) as object,
      }),
    );
  });

  it('lists only goals of the user', async () => {
    await service.findAll(userId, { archived: false });

    expect(prisma.goal.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId, isArchived: false } }),
    );
  });

  it('throws when the goal is not visible to the user', async () => {
    prisma.goal.findFirst.mockResolvedValue(null);

    await expect(service.findOne(userId, goalId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(service.findOwned(userId, goalId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.goal.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: goalId, userId } }),
    );
  });

  it.each([
    ['Europe/Lisbon', 'Europe/Lisbon'],
    [null, 'America/Sao_Paulo'],
  ])('resolves the timezone for override %s', async (timezone, expected) => {
    prisma.goal.findFirst.mockResolvedValue({
      id: goalId,
      isArchived: false,
      timezone,
      user: { timezone: 'America/Sao_Paulo' },
    });

    await expect(service.findOwned(userId, goalId)).resolves.toMatchObject({
      effectiveTimezone: expected,
    });
  });

  it('maps a missing record on update to not found', async () => {
    prisma.goal.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('missing', {
        code: 'P2025',
        clientVersion: 'test',
      }),
    );

    await expect(service.update(userId, goalId, {})).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.goal.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: goalId, userId } }),
    );
  });

  it('rethrows unexpected errors on update', async () => {
    const failure = new Error('connection lost');
    prisma.goal.update.mockRejectedValue(failure);

    await expect(service.update(userId, goalId, {})).rejects.toBe(failure);
  });

  it('deletes only an owned goal', async () => {
    prisma.goal.deleteMany.mockResolvedValue({ count: 0 });

    await expect(service.remove(userId, goalId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.goal.deleteMany).toHaveBeenCalledWith({
      where: { id: goalId, userId },
    });
  });
});
