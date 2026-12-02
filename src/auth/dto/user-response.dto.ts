import { ApiProperty } from '@nestjs/swagger';

export class UserResponseDto {
  @ApiProperty({ example: '7b0f6c1e-2f4a-4d6e-9a53-0c9b1f2e8d41' })
  id: string;

  @ApiProperty({ example: 'jane.doe@example.com' })
  email: string;

  @ApiProperty({ type: String, example: 'Jane Doe', nullable: true })
  name: string | null;

  @ApiProperty({ example: 'America/Sao_Paulo' })
  timezone: string;

  @ApiProperty({ example: '2026-12-02T12:00:00.000Z' })
  createdAt: Date;
}
