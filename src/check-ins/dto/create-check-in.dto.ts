import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, MaxLength, ValidateIf } from 'class-validator';
import { IsCalendarDate } from '../../common/date/is-calendar-date.decorator';

export class CreateCheckInDto {
  @ApiPropertyOptional({
    example: '2026-12-01',
    description:
      "Local calendar day. Defaults to today in the goal's timezone; future days are rejected.",
  })
  @ValidateIf((_dto, value) => value !== undefined)
  @IsCalendarDate()
  date?: string;

  @ApiPropertyOptional({ example: 'Finished chapter 3.', maxLength: 500 })
  @ValidateIf((_dto, value) => value !== undefined)
  @IsString()
  @MaxLength(500)
  note?: string;
}
