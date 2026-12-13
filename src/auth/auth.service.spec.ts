import { randomBytes, randomUUID } from 'node:crypto';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import * as argon2 from 'argon2';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService, hashRefreshToken } from './auth.service';

describe('AuthService', () => {
  const password = randomUUID();
  const user = { id: randomUUID(), email: 'jane@example.com' };

  const prisma = {
    user: { create: jest.fn(), findUnique: jest.fn() },
    refreshToken: {
      create: jest.fn(),
      findUnique: jest.fn(),
      updateMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  let service: AuthService;
  let passwordHash: string;

  const storedToken = (
    overrides: { revokedAt?: Date; expiresAt?: Date } = {},
  ): Record<string, unknown> => ({
    id: randomUUID(),
    userId: user.id,
    user,
    revokedAt: null,
    expiresAt: new Date(Date.now() + 60_000),
    ...overrides,
  });

  const revokeAllCall = {
    where: { userId: user.id, revokedAt: null },
    data: { revokedAt: expect.any(Date) as Date },
  };

  beforeAll(async () => {
    passwordHash = await argon2.hash(password);
  });

  beforeEach(async () => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation(
      (callback: (client: typeof prisma) => unknown): unknown =>
        callback(prisma),
    );
    prisma.refreshToken.updateMany.mockResolvedValue({ count: 1 });

    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: JwtService,
          useValue: new JwtService({ secret: randomBytes(32).toString('hex') }),
        },
        { provide: ConfigService, useValue: { getOrThrow: (): number => 7 } },
      ],
    }).compile();

    service = moduleRef.get(AuthService);
  });

  describe('register', () => {
    it('stores an argon2id hash instead of the password', async () => {
      prisma.user.create.mockResolvedValue(user);

      await service.register({ email: user.email, password });

      const [[args]] = prisma.user.create.mock.calls as [
        [{ data: { passwordHash: string }; select: Record<string, boolean> }],
      ];
      expect(args.data.passwordHash).toMatch(/^\$argon2id\$/);
      await expect(
        argon2.verify(args.data.passwordHash, password),
      ).resolves.toBe(true);
      expect(args.select).not.toHaveProperty('passwordHash');
    });

    it('maps a duplicate email to a conflict', async () => {
      prisma.user.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('duplicate', {
          code: 'P2002',
          clientVersion: 'test',
        }),
      );

      await expect(
        service.register({ email: user.email, password }),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('rethrows unexpected errors', async () => {
      const failure = new Error('connection lost');
      prisma.user.create.mockRejectedValue(failure);

      await expect(
        service.register({ email: user.email, password }),
      ).rejects.toBe(failure);
    });
  });

  describe('login', () => {
    it('returns a token pair and persists only the refresh token hash', async () => {
      prisma.user.findUnique.mockResolvedValue({ ...user, passwordHash });

      const tokens = await service.login({ email: user.email, password });

      expect(tokens.accessToken.split('.')).toHaveLength(3);
      expect(prisma.refreshToken.create).toHaveBeenCalledWith({
        data: {
          userId: user.id,
          tokenHash: hashRefreshToken(tokens.refreshToken),
          expiresAt: expect.any(Date) as Date,
        },
      });
    });

    it('rejects a wrong password', async () => {
      prisma.user.findUnique.mockResolvedValue({ ...user, passwordHash });

      await expect(
        service.login({ email: user.email, password: randomUUID() }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    });

    it('rejects an unknown email', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.login({ email: user.email, password }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });

  describe('refresh', () => {
    it('revokes the used token and issues a new pair', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue(storedToken());
      const used = randomUUID();

      const tokens = await service.refresh(used);

      expect(tokens.refreshToken).not.toBe(used);
      expect(prisma.refreshToken.updateMany).toHaveBeenCalledTimes(1);
      expect(prisma.refreshToken.create).toHaveBeenCalledTimes(1);
    });

    it('rejects an unknown token', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue(null);

      await expect(service.refresh(randomUUID())).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('rejects an expired token', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue(
        storedToken({ expiresAt: new Date(Date.now() - 1000) }),
      );

      await expect(service.refresh(randomUUID())).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    });

    it('ends every session when a revoked token is reused', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue(
        storedToken({ revokedAt: new Date() }),
      );

      await expect(service.refresh(randomUUID())).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith(
        revokeAllCall,
      );
      expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    });

    it('treats losing a concurrent rotation as reuse', async () => {
      prisma.refreshToken.findUnique.mockResolvedValue(storedToken());
      prisma.refreshToken.updateMany.mockResolvedValueOnce({ count: 0 });

      await expect(service.refresh(randomUUID())).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      expect(prisma.refreshToken.updateMany).toHaveBeenLastCalledWith(
        revokeAllCall,
      );
      expect(prisma.refreshToken.create).not.toHaveBeenCalled();
    });
  });

  describe('getRefreshCookieSettings', () => {
    it.each([
      ['production', true],
      ['development', false],
    ])(
      'marks the cookie secure only in production (%s)',
      async (nodeEnv, secure) => {
        const moduleRef = await Test.createTestingModule({
          providers: [
            AuthService,
            { provide: PrismaService, useValue: prisma },
            { provide: JwtService, useValue: new JwtService({ secret: 'x' }) },
            {
              provide: ConfigService,
              useValue: {
                getOrThrow: (): number => 14,
                get: (): string => nodeEnv,
              },
            },
          ],
        }).compile();

        expect(moduleRef.get(AuthService).getRefreshCookieSettings()).toEqual({
          ttlDays: 14,
          secure,
        });
      },
    );
  });

  describe('getProfile', () => {
    it('returns the profile without sensitive fields', async () => {
      prisma.user.findUnique.mockResolvedValue({ ...user, name: null });

      await service.getProfile(user.id);

      expect(prisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: user.id },
        select: {
          id: true,
          email: true,
          name: true,
          timezone: true,
          createdAt: true,
        },
      });
    });

    it('rejects a user that no longer exists', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(service.getProfile(user.id)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });
  });

  describe('logout', () => {
    it('revokes the presented token that is still active', async () => {
      const token = randomUUID();

      await service.logout(token);

      expect(prisma.refreshToken.updateMany).toHaveBeenCalledWith({
        where: { tokenHash: hashRefreshToken(token), revokedAt: null },
        data: { revokedAt: expect.any(Date) as Date },
      });
    });
  });
});
