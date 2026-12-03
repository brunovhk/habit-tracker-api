import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { GoalsService, OwnedGoal } from '../goals/goals.service';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CheckInsService } from './check-ins.service';

describe('CheckInsService', () => {
  const userId = randomUUID();
  const goal: OwnedGoal = {
    id: randomUUID(),
    isArchived: false,
    effectiveTimezone: 'America/Sao_Paulo',
    createdAt: new Date('2026-11-01T00:00:00Z'),
  };
  const prisma = {
    checkIn: { create: jest.fn(), findMany: jest.fn(), deleteMany: jest.fn() },
  };
  const goalsService = { findOwned: jest.fn() };
  let service: CheckInsService;

  const record = (date: string): Record<string, unknown> => ({
    id: randomUUID(),
    goalId: goal.id,
    date: new Date(`${date}T00:00:00.000Z`),
    note: null,
    createdAt: new Date(),
  });

  const prismaError = (code: string): Error =>
    new Prisma.PrismaClientKnownRequestError(code, {
      code,
      clientVersion: 'test',
    });

  beforeEach(async () => {
    jest.resetAllMocks();
    // 01:00 UTC on Dec 2nd is still Dec 1st in Sao Paulo.
    jest.useFakeTimers({ now: new Date('2026-12-02T01:00:00Z') });
    goalsService.findOwned.mockResolvedValue(goal);
    prisma.checkIn.create.mockResolvedValue(record('2026-12-01'));

    const moduleRef = await Test.createTestingModule({
      providers: [
        CheckInsService,
        { provide: PrismaService, useValue: prisma },
        { provide: GoalsService, useValue: goalsService },
      ],
    }).compile();
    service = moduleRef.get(CheckInsService);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("defaults to today in the goal's timezone", async () => {
    const result = await service.create(userId, goal.id, {});

    expect(result.date).toBe('2026-12-01');
    expect(prisma.checkIn.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          goalId: goal.id,
          date: new Date('2026-12-01T00:00:00.000Z'),
          note: undefined,
        },
      }),
    );
  });

  it('accepts a past date', async () => {
    await service.create(userId, goal.id, { date: '2020-01-15' });

    expect(prisma.checkIn.create).toHaveBeenCalledTimes(1);
  });

  it("rejects a day that has not started in the goal's timezone", async () => {
    await expect(
      service.create(userId, goal.id, { date: '2026-12-02' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.checkIn.create).not.toHaveBeenCalled();
  });

  it('rejects check-ins on archived goals', async () => {
    goalsService.findOwned.mockResolvedValue({ ...goal, isArchived: true });

    await expect(service.create(userId, goal.id, {})).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(prisma.checkIn.create).not.toHaveBeenCalled();
  });

  it.each([
    ['P2002', ConflictException],
    ['P2003', NotFoundException],
  ])('maps %s to an HTTP error', async (code, exception) => {
    prisma.checkIn.create.mockRejectedValue(prismaError(code));

    await expect(service.create(userId, goal.id, {})).rejects.toBeInstanceOf(
      exception,
    );
  });

  it('rethrows unexpected errors', async () => {
    const failure = new Error('connection lost');
    prisma.checkIn.create.mockRejectedValue(failure);

    await expect(service.create(userId, goal.id, {})).rejects.toBe(failure);
  });

  it('does not touch check-ins of a goal the user cannot see', async () => {
    goalsService.findOwned.mockRejectedValue(new NotFoundException());

    await expect(service.create(userId, goal.id, {})).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(
      service.findByMonth(userId, goal.id, { month: '2026-12' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.checkIn.create).not.toHaveBeenCalled();
    expect(prisma.checkIn.findMany).not.toHaveBeenCalled();
  });

  it('deletes the check-in of a day, even on an archived goal', async () => {
    goalsService.findOwned.mockResolvedValue({ ...goal, isArchived: true });
    prisma.checkIn.deleteMany.mockResolvedValue({ count: 1 });

    await service.remove(userId, goal.id, '2026-11-30');

    expect(prisma.checkIn.deleteMany).toHaveBeenCalledWith({
      where: { goalId: goal.id, date: new Date('2026-11-30T00:00:00.000Z') },
    });
  });

  it('reports a day without a check-in as not found', async () => {
    prisma.checkIn.deleteMany.mockResolvedValue({ count: 0 });

    await expect(
      service.remove(userId, goal.id, '2026-11-30'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('filters by the bounds of the month', async () => {
    prisma.checkIn.findMany.mockResolvedValue([record('2026-11-30')]);

    const result = await service.findByMonth(userId, goal.id, {
      month: '2026-11',
    });

    expect(result.map((checkIn) => checkIn.date)).toEqual(['2026-11-30']);
    expect(prisma.checkIn.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          goalId: goal.id,
          date: {
            gte: new Date('2026-11-01T00:00:00.000Z'),
            lte: new Date('2026-11-30T00:00:00.000Z'),
          },
        },
      }),
    );
  });
});
