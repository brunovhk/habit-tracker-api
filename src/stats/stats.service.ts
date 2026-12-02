import { Injectable } from '@nestjs/common';
import { fromDatabaseDate, getLocalDate } from '../common/date/local-date';
import { GoalsService } from '../goals/goals.service';
import { PrismaService } from '../prisma/prisma.service';
import { GoalStatsResponseDto } from './dto/goal-stats-response.dto';
import { calculateStreakStats } from './streak-calculator';

@Injectable()
export class StatsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly goalsService: GoalsService,
  ) {}

  async getGoalStats(
    userId: string,
    goalId: string,
  ): Promise<GoalStatsResponseDto> {
    const goal = await this.goalsService.findOwned(userId, goalId);
    const checkIns = await this.prisma.checkIn.findMany({
      where: { goalId: goal.id },
      select: { date: true },
    });

    return calculateStreakStats({
      checkInDates: checkIns.map((checkIn) => fromDatabaseDate(checkIn.date)),
      today: getLocalDate(new Date(), goal.effectiveTimezone),
      createdDate: getLocalDate(goal.createdAt, goal.effectiveTimezone),
    });
  }
}
