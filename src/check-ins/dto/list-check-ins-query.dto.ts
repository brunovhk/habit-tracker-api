import { ApiProperty } from '@nestjs/swagger';
import { Matches } from 'class-validator';
import { CALENDAR_MONTH_PATTERN } from '../../common/date/local-date';

export class ListCheckInsQueryDto {
  @ApiProperty({ example: '2026-12' })
  @Matches(CALENDAR_MONTH_PATTERN, { message: 'month must use YYYY-MM format' })
  month: string;
}
