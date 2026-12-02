import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsNotEmpty,
  IsString,
  IsTimeZone,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { trimString } from '../../common/dto/transforms';

export class UpdateGoalDto {
  @ApiPropertyOptional({ example: 'Read for 30 minutes', maxLength: 120 })
  @ValidateIf((_dto, value) => value !== undefined)
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  title?: string;

  @ApiPropertyOptional({
    type: String,
    example: 'Fiction counts too.',
    maxLength: 1000,
    nullable: true,
    description: 'Send null to clear.',
  })
  @ValidateIf((_dto, value) => value !== undefined && value !== null)
  @IsString()
  @MaxLength(1000)
  description?: string | null;

  @ApiPropertyOptional({
    type: String,
    example: 'Europe/Lisbon',
    nullable: true,
    description: "Send null to fall back to the owner's timezone.",
  })
  @ValidateIf((_dto, value) => value !== undefined && value !== null)
  @IsTimeZone()
  timezone?: string | null;

  @ApiPropertyOptional({ example: true })
  @ValidateIf((_dto, value) => value !== undefined)
  @IsBoolean()
  isArchived?: boolean;
}
