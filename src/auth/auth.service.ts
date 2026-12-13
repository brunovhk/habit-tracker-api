import { createHash, randomBytes } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { isPrismaError, PrismaErrorCode } from '../common/prisma/prisma-errors';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { UserResponseDto } from './dto/user-response.dto';
import type { AccessTokenPayload } from './interfaces/authenticated-user.interface';
import type { TokenPair } from './interfaces/token-pair.interface';

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;
const REFRESH_TOKEN_BYTES = 32;

/** How the refresh token cookie must be issued, derived from the configuration. */
export interface RefreshCookieSettings {
  ttlDays: number;
  secure: boolean;
}

interface TokenOwner {
  id: string;
  email: string;
}

/**
 * Refresh tokens are high-entropy random strings, so a fast digest is enough to
 * keep them unusable if the database leaks, while still allowing indexed lookup.
 */
export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class AuthService {
  private dummyPasswordHash?: Promise<string>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async register(dto: RegisterDto): Promise<UserResponseDto> {
    const passwordHash = await argon2.hash(dto.password);

    try {
      return await this.prisma.user.create({
        data: {
          email: dto.email,
          passwordHash,
          name: dto.name,
          timezone: dto.timezone,
        },
        select: {
          id: true,
          email: true,
          name: true,
          timezone: true,
          createdAt: true,
        },
      });
    } catch (error: unknown) {
      if (isPrismaError(error, PrismaErrorCode.UniqueViolation)) {
        throw new ConflictException('Email is already registered');
      }
      throw error;
    }
  }

  async login(dto: LoginDto): Promise<TokenPair> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      select: { id: true, email: true, passwordHash: true },
    });

    // Always run one verification so response time does not reveal whether the
    // e-mail address is registered.
    const passwordMatches = await argon2.verify(
      user?.passwordHash ?? (await this.getDummyPasswordHash()),
      dto.password,
    );

    if (!user || !passwordMatches) {
      throw new UnauthorizedException('Invalid email or password');
    }

    return this.issueTokens(user, this.prisma);
  }

  /**
   * Exchanges a refresh token for a new token pair. Each token is single-use:
   * presenting a revoked one is treated as theft and ends every session.
   */
  async refresh(refreshToken: string): Promise<TokenPair> {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashRefreshToken(refreshToken) },
      include: { user: { select: { id: true, email: true } } },
    });

    if (!stored) {
      throw this.invalidRefreshToken();
    }

    if (stored.revokedAt) {
      await this.revokeAllTokens(stored.userId);
      throw this.invalidRefreshToken();
    }

    if (stored.expiresAt.getTime() <= Date.now()) {
      throw this.invalidRefreshToken();
    }

    const tokens = await this.prisma.$transaction(async (transaction) => {
      // The `revokedAt: null` condition lets only one concurrent request win.
      const { count } = await transaction.refreshToken.updateMany({
        where: { id: stored.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      return count === 1 ? this.issueTokens(stored.user, transaction) : null;
    });

    if (!tokens) {
      await this.revokeAllTokens(stored.userId);
      throw this.invalidRefreshToken();
    }

    return tokens;
  }

  getRefreshCookieSettings(): RefreshCookieSettings {
    return {
      ttlDays: this.configService.getOrThrow<number>('REFRESH_TOKEN_TTL_DAYS'),
      secure: this.configService.get<string>('NODE_ENV') === 'production',
    };
  }

  /** Returns the profile of the signed-in user. */
  async getProfile(userId: string): Promise<UserResponseDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        name: true,
        timezone: true,
        createdAt: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('User no longer exists');
    }

    return user;
  }

  /**
   * Revokes a refresh token. Holding the token is the credential, so no access
   * token is needed, and revoking an unknown or already revoked token is a no-op.
   */
  async logout(refreshToken: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: {
        tokenHash: hashRefreshToken(refreshToken),
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });
  }

  private async issueTokens(
    user: TokenOwner,
    client: Prisma.TransactionClient,
  ): Promise<TokenPair> {
    const payload: AccessTokenPayload = { sub: user.id, email: user.email };
    const accessToken = await this.jwtService.signAsync(payload);
    const refreshToken = randomBytes(REFRESH_TOKEN_BYTES).toString('base64url');
    const ttlDays = this.configService.getOrThrow<number>(
      'REFRESH_TOKEN_TTL_DAYS',
    );

    await client.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: hashRefreshToken(refreshToken),
        expiresAt: new Date(Date.now() + ttlDays * MILLISECONDS_PER_DAY),
      },
    });

    return { accessToken, refreshToken };
  }

  private async revokeAllTokens(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private getDummyPasswordHash(): Promise<string> {
    this.dummyPasswordHash ??= argon2.hash(randomBytes(32));
    return this.dummyPasswordHash;
  }

  private invalidRefreshToken(): UnauthorizedException {
    return new UnauthorizedException('Invalid or expired refresh token');
  }
}
