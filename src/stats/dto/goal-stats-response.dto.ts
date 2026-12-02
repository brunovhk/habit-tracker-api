import { ApiProperty } from '@nestjs/swagger';

export class GoalStatsResponseDto {
  @ApiProperty({
    example: 3,
    description: 'Consecutive days ending today or yesterday.',
  })
  currentStreak: number;

  @ApiProperty({ example: 12, description: 'Best consecutive run ever.' })
  longestStreak: number;

  @ApiProperty({
    example: 87.5,
    minimum: 0,
    maximum: 100,
    description:
      'Percentage of tracked days with a check-in. Tracking starts at goal creation or the first check-in, whichever is earlier; today counts only once checked in.',
  })
  completionRate: number;

  @ApiProperty({ example: 42 })
  totalCheckIns: number;
}
