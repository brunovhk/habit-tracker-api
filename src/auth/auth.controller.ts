import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiBearerAuth,
  ApiCookieAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { CurrentUser } from './decorators/current-user.decorator';
import { Public } from './decorators/public.decorator';
import { AccessTokenResponseDto } from './dto/access-token-response.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { UserResponseDto } from './dto/user-response.dto';
import type { AuthenticatedUser } from './interfaces/authenticated-user.interface';
import type { TokenPair } from './interfaces/token-pair.interface';
import {
  clearRefreshCookie,
  readRefreshCookie,
  setRefreshCookie,
} from './refresh-cookie';
import { ErrorResponseDto } from '../common/dto/error-response.dto';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
  ) {}

  @Public()
  @UseGuards(ThrottlerGuard)
  @ApiResponse({
    status: 429,
    type: ErrorResponseDto,
    description: 'Too many requests.',
  })
  @Post('register')
  @ApiOperation({ summary: 'Create a new account' })
  @ApiResponse({ status: 201, type: UserResponseDto })
  @ApiResponse({
    status: 400,
    type: ErrorResponseDto,
    description: 'Validation failed.',
  })
  @ApiResponse({
    status: 409,
    type: ErrorResponseDto,
    description: 'Email is already registered.',
  })
  register(@Body() dto: RegisterDto): Promise<UserResponseDto> {
    return this.authService.register(dto);
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @ApiResponse({
    status: 429,
    type: ErrorResponseDto,
    description: 'Too many requests.',
  })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Exchange credentials for a token pair' })
  @ApiResponse({
    status: 200,
    type: AccessTokenResponseDto,
    description:
      'Returns the access token and sets the refresh token as an HttpOnly cookie.',
  })
  @ApiResponse({
    status: 400,
    type: ErrorResponseDto,
    description: 'Validation failed.',
  })
  @ApiResponse({
    status: 401,
    type: ErrorResponseDto,
    description: 'Invalid email or password.',
  })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AccessTokenResponseDto> {
    return this.respondWithTokens(response, await this.authService.login(dto));
  }

  @Public()
  @UseGuards(ThrottlerGuard)
  @ApiResponse({
    status: 429,
    type: ErrorResponseDto,
    description: 'Too many requests.',
  })
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth('refresh_token')
  @ApiOperation({
    summary: 'Rotate the refresh token cookie into a new access token',
  })
  @ApiResponse({
    status: 200,
    type: AccessTokenResponseDto,
    description:
      'Returns a new access token and sets a rotated refresh token cookie.',
  })
  @ApiResponse({
    status: 401,
    type: ErrorResponseDto,
    description: 'Missing, invalid or expired refresh token cookie.',
  })
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AccessTokenResponseDto> {
    const refreshToken = readRefreshCookie(request);

    if (!refreshToken) {
      throw new UnauthorizedException('Missing refresh token');
    }

    try {
      return this.respondWithTokens(
        response,
        await this.authService.refresh(refreshToken),
      );
    } catch (error: unknown) {
      clearRefreshCookie(response, this.isSecure());
      throw error;
    }
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get the signed-in user' })
  @ApiResponse({ status: 200, type: UserResponseDto })
  @ApiResponse({
    status: 401,
    type: ErrorResponseDto,
    description: 'Missing or invalid access token.',
  })
  me(@CurrentUser() user: AuthenticatedUser): Promise<UserResponseDto> {
    return this.authService.getProfile(user.id);
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiCookieAuth('refresh_token')
  @ApiOperation({ summary: 'Revoke the refresh token cookie and clear it' })
  @ApiResponse({
    status: 204,
    description: 'The session is closed; repeating the call is harmless.',
  })
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const refreshToken = readRefreshCookie(request);

    if (refreshToken) {
      await this.authService.logout(refreshToken);
    }
    clearRefreshCookie(response, this.isSecure());
  }

  private respondWithTokens(
    response: Response,
    tokens: TokenPair,
  ): AccessTokenResponseDto {
    setRefreshCookie(
      response,
      tokens.refreshToken,
      this.configService.getOrThrow<number>('REFRESH_TOKEN_TTL_DAYS'),
      this.isSecure(),
    );
    return { accessToken: tokens.accessToken };
  }

  private isSecure(): boolean {
    return this.configService.get<string>('NODE_ENV') === 'production';
  }
}
