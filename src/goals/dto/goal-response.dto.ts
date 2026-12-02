import { ApiProperty } from '@nestjs/swagger';

export class GoalResponseDto {
  @ApiProperty({ example: '3d1f7a52-8c4b-4b0e-9f61-2a7c5e9d1b34' })
  id: string;

  @ApiProperty({ example: 'Read for 20 minutes' })
  title: string;

  @ApiProperty({
    type: String,
    example: 'Any non-fiction book counts.',
    nullable: true,
  })
  description: string | null;

  @ApiProperty({ type: String, example: 'America/Sao_Paulo', nullable: true })
  timezone: string | null;

  @ApiProperty({ example: false })
  isArchived: boolean;

  @ApiProperty({ example: '2026-12-02T12:00:00.000Z' })
  createdAt: Date;

  @ApiProperty({ example: '2026-12-02T12:00:00.000Z' })
  updatedAt: Date;
}
