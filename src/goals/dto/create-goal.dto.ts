import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsString,
  IsTimeZone,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { trimString } from '../../common/dto/transforms';

export class CreateGoalDto {
  @ApiProperty({ example: 'Read for 20 minutes', maxLength: 120 })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  title: string;

  @ApiPropertyOptional({
    example: 'Any non-fiction book counts.',
    maxLength: 1000,
  })
  @ValidateIf((_dto, value) => value !== undefined)
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional({
    example: 'America/Sao_Paulo',
    description: "IANA timezone override. Defaults to the owner's timezone.",
  })
  @ValidateIf((_dto, value) => value !== undefined)
  @IsTimeZone()
  timezone?: string;
}
