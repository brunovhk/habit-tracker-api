import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, ValidateIf } from 'class-validator';
import { parseBooleanString } from '../../common/dto/transforms';

export class ListGoalsQueryDto {
  @ApiPropertyOptional({
    example: false,
    description: 'Filter by archive state. Omit to list every goal.',
  })
  @ValidateIf((_dto, value) => value !== undefined)
  @Transform(parseBooleanString)
  @IsBoolean()
  archived?: boolean;
}
