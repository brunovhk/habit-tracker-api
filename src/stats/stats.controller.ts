import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { GoalStatsResponseDto } from './dto/goal-stats-response.dto';
import { StatsService } from './stats.service';
import { ErrorResponseDto } from '../common/dto/error-response.dto';

@ApiTags('stats')
@ApiBearerAuth()
@Controller('goals/:id/stats')
export class StatsController {
  constructor(private readonly statsService: StatsService) {}

  @Get()
  @ApiOperation({ summary: 'Streaks and completion rate of a goal' })
  @ApiResponse({ status: 200, type: GoalStatsResponseDto })
  @ApiResponse({
    status: 400,
    type: ErrorResponseDto,
    description: 'The id is not a UUID.',
  })
  @ApiResponse({
    status: 401,
    type: ErrorResponseDto,
    description: 'Missing or invalid access token.',
  })
  @ApiResponse({
    status: 404,
    type: ErrorResponseDto,
    description: 'Goal not found.',
  })
  getGoalStats(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) goalId: string,
  ): Promise<GoalStatsResponseDto> {
    return this.statsService.getGoalStats(user.id, goalId);
  }
}
