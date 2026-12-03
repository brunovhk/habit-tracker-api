import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  fromDatabaseDate,
  getLocalDate,
  getMonthBounds,
  toDatabaseDate,
} from '../common/date/local-date';
import { isPrismaError, PrismaErrorCode } from '../common/prisma/prisma-errors';
import { GoalsService } from '../goals/goals.service';
import { PrismaService } from '../prisma/prisma.service';
import { CheckInResponseDto } from './dto/check-in-response.dto';
import { CreateCheckInDto } from './dto/create-check-in.dto';
import { ListCheckInsQueryDto } from './dto/list-check-ins-query.dto';

const CHECK_IN_SELECT = {
  id: true,
  goalId: true,
  date: true,
  note: true,
  createdAt: true,
} as const;

interface CheckInRecord extends Omit<CheckInResponseDto, 'date'> {
  date: Date;
}

function toResponse(record: CheckInRecord): CheckInResponseDto {
  return { ...record, date: fromDatabaseDate(record.date) };
}

@Injectable()
export class CheckInsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly goalsService: GoalsService,
  ) {}

  async create(
    userId: string,
    goalId: string,
    dto: CreateCheckInDto,
  ): Promise<CheckInResponseDto> {
    const goal = await this.goalsService.findOwned(userId, goalId);

    if (goal.isArchived) {
      throw new ConflictException('Archived goals do not accept check-ins');
    }

    const today = getLocalDate(new Date(), goal.effectiveTimezone);
    const date = dto.date ?? today;

    // `YYYY-MM-DD` strings sort chronologically.
    if (date > today) {
      throw new BadRequestException('date cannot be in the future');
    }

    try {
      const record = await this.prisma.checkIn.create({
        data: { goalId: goal.id, date: toDatabaseDate(date), note: dto.note },
        select: CHECK_IN_SELECT,
      });
      return toResponse(record);
    } catch (error: unknown) {
      if (isPrismaError(error, PrismaErrorCode.UniqueViolation)) {
        throw new ConflictException(`A check-in already exists for ${date}`);
      }
      // The goal was deleted after the ownership check.
      if (isPrismaError(error, PrismaErrorCode.ForeignKeyViolation)) {
        throw new NotFoundException('Goal not found');
      }
      throw error;
    }
  }

  /** Allowed on archived goals too, so mistakes in history can be fixed. */
  async remove(userId: string, goalId: string, date: string): Promise<void> {
    const goal = await this.goalsService.findOwned(userId, goalId);
    const { count } = await this.prisma.checkIn.deleteMany({
      where: { goalId: goal.id, date: toDatabaseDate(date) },
    });

    if (count === 0) {
      throw new NotFoundException(`No check-in exists for ${date}`);
    }
  }

  async findByMonth(
    userId: string,
    goalId: string,
    query: ListCheckInsQueryDto,
  ): Promise<CheckInResponseDto[]> {
    const goal = await this.goalsService.findOwned(userId, goalId);
    const { first, last } = getMonthBounds(query.month);

    const records = await this.prisma.checkIn.findMany({
      where: { goalId: goal.id, date: { gte: first, lte: last } },
      orderBy: { date: 'asc' },
      select: CHECK_IN_SELECT,
    });
    return records.map(toResponse);
  }
}
