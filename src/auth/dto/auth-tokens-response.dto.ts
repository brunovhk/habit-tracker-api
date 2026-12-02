import { ApiProperty } from '@nestjs/swagger';

export class AuthTokensResponseDto {
  @ApiProperty({ example: 'eyJhbGciOi...<header.payload.signature>' })
  accessToken: string;

  @ApiProperty({ example: 'example-refresh-token' })
  refreshToken: string;
}
