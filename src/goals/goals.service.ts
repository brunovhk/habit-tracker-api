import { Injectable, NotFoundException } from '@nestjs/common';
import { isPrismaError, PrismaErrorCode } from '../common/prisma/prisma-errors';
import { PrismaService } from '../prisma/prisma.service';
import { CreateGoalDto } from './dto/create-goal.dto';
import { GoalResponseDto } from './dto/goal-response.dto';
import { ListGoalsQueryDto } from './dto/list-goals-query.dto';
import { UpdateGoalDto } from './dto/update-goal.dto';

const GOAL_SELECT = {
  id: true,
  title: true,
  description: true,
  timezone: true,
  isArchived: true,
  createdAt: true,
  updatedAt: true,
} as const;

export interface OwnedGoal {
  id: string;
  isArchived: boolean;
  /** The goal's own timezone, or the owner's when it has no override. */
  effectiveTimezone: string;
  createdAt: Date;
}

/** Every query is filtered by `userId`, so foreign goals look nonexistent. */
@Injectable()
export class GoalsService {
  constructor(private readonly prisma: PrismaService) {}

  create(userId: string, dto: CreateGoalDto): Promise<GoalResponseDto> {
    return this.prisma.goal.create({
      data: {
        userId,
        title: dto.title,
        description: dto.description,
        timezone: dto.timezone,
      },
      select: GOAL_SELECT,
    });
  }

  findAll(
    userId: string,
    query: ListGoalsQueryDto,
  ): Promise<GoalResponseDto[]> {
    return this.prisma.goal.findMany({
      where: { userId, isArchived: query.archived },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      select: GOAL_SELECT,
    });
  }

  async findOne(userId: string, goalId: string): Promise<GoalResponseDto> {
    const goal = await this.prisma.goal.findFirst({
      where: { id: goalId, userId },
      select: GOAL_SELECT,
    });

    if (!goal) {
      throw this.notFound();
    }
    return goal;
  }

  async findOwned(userId: string, goalId: string): Promise<OwnedGoal> {
    const goal = await this.prisma.goal.findFirst({
      where: { id: goalId, userId },
      select: {
        id: true,
        isArchived: true,
        timezone: true,
        createdAt: true,
        user: { select: { timezone: true } },
      },
    });

    if (!goal) {
      throw this.notFound();
    }
    return {
      id: goal.id,
      isArchived: goal.isArchived,
      effectiveTimezone: goal.timezone ?? goal.user.timezone,
      createdAt: goal.createdAt,
    };
  }

  async update(
    userId: string,
    goalId: string,
    dto: UpdateGoalDto,
  ): Promise<GoalResponseDto> {
    try {
      return await this.prisma.goal.update({
        where: { id: goalId, userId },
        data: {
          title: dto.title,
          description: dto.description,
          timezone: dto.timezone,
          isArchived: dto.isArchived,
        },
        select: GOAL_SELECT,
      });
    } catch (error: unknown) {
      if (isPrismaError(error, PrismaErrorCode.RecordNotFound)) {
        throw this.notFound();
      }
      throw error;
    }
  }

  async remove(userId: string, goalId: string): Promise<void> {
    const { count } = await this.prisma.goal.deleteMany({
      where: { id: goalId, userId },
    });

    if (count === 0) {
      throw this.notFound();
    }
  }

  private notFound(): NotFoundException {
    return new NotFoundException('Goal not found');
  }
}
