import { ApiProperty } from '@nestjs/swagger';

export class CheckInResponseDto {
  @ApiProperty({ example: '9a2c4e6f-1b3d-4f5a-8c7e-0d9b2a4c6e81' })
  id: string;

  @ApiProperty({ example: '3d1f7a52-8c4b-4b0e-9f61-2a7c5e9d1b34' })
  goalId: string;

  @ApiProperty({ example: '2026-12-01' })
  date: string;

  @ApiProperty({ type: String, example: 'Finished chapter 3.', nullable: true })
  note: string | null;

  @ApiProperty({ example: '2026-12-01T21:15:00.000Z' })
  createdAt: Date;
}
