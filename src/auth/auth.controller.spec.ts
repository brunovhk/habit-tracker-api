import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { REFRESH_COOKIE_NAME } from './refresh-cookie';

describe('AuthController', () => {
  const tokens = { accessToken: 'access', refreshToken: 'refresh' };
  const authService = {
    login: jest.fn(),
    refresh: jest.fn(),
    logout: jest.fn(),
    getProfile: jest.fn(),
  };
  const response = { cookie: jest.fn(), clearCookie: jest.fn() };
  const asResponse = (): Response => response as unknown as Response;
  const requestWith = (cookies: Record<string, string>): Request =>
    ({ cookies }) as unknown as Request;

  // Built directly: the controller's ThrottlerGuard needs the throttler module.
  const createController = (nodeEnv: string): AuthController =>
    new AuthController(
      authService as unknown as AuthService,
      {
        getOrThrow: (): number => 7,
        get: (): string => nodeEnv,
      } as unknown as ConfigService,
    );

  beforeEach(() => {
    jest.resetAllMocks();
  });

  describe('login', () => {
    it('returns only the access token and sets the refresh cookie', async () => {
      authService.login.mockResolvedValue(tokens);
      const controller = createController('development');

      const result = await controller.login(
        { email: 'jane@example.com', password: 'secret' },
        asResponse(),
      );

      expect(result).toEqual({ accessToken: 'access' });
      expect(response.cookie).toHaveBeenCalledWith(
        REFRESH_COOKIE_NAME,
        'refresh',
        expect.objectContaining({ httpOnly: true, secure: false }),
      );
    });

    it('marks the cookie Secure in production', async () => {
      authService.login.mockResolvedValue(tokens);
      const controller = createController('production');

      await controller.login(
        { email: 'jane@example.com', password: 'secret' },
        asResponse(),
      );

      expect(response.cookie).toHaveBeenCalledWith(
        REFRESH_COOKIE_NAME,
        'refresh',
        expect.objectContaining({ secure: true }),
      );
    });
  });

  describe('refresh', () => {
    it('rotates the cookie and returns the new access token', async () => {
      authService.refresh.mockResolvedValue(tokens);
      const controller = createController('development');

      const result = await controller.refresh(
        requestWith({ [REFRESH_COOKIE_NAME]: 'old' }),
        asResponse(),
      );

      expect(authService.refresh).toHaveBeenCalledWith('old');
      expect(result).toEqual({ accessToken: 'access' });
      expect(response.cookie).toHaveBeenCalledTimes(1);
    });

    it('rejects a request without the cookie before touching the service', async () => {
      const controller = createController('development');

      await expect(
        controller.refresh(requestWith({}), asResponse()),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(authService.refresh).not.toHaveBeenCalled();
    });

    it('clears the cookie when the service rejects the token', async () => {
      authService.refresh.mockRejectedValue(new UnauthorizedException());
      const controller = createController('development');

      await expect(
        controller.refresh(
          requestWith({ [REFRESH_COOKIE_NAME]: 'stale' }),
          asResponse(),
        ),
      ).rejects.toBeInstanceOf(UnauthorizedException);
      expect(response.clearCookie).toHaveBeenCalledTimes(1);
      expect(response.cookie).not.toHaveBeenCalled();
    });
  });

  describe('logout', () => {
    it('revokes the cookie token and clears the cookie', async () => {
      authService.logout.mockResolvedValue(undefined);
      const controller = createController('development');

      await controller.logout(
        requestWith({ [REFRESH_COOKIE_NAME]: 'active' }),
        asResponse(),
      );

      expect(authService.logout).toHaveBeenCalledWith('active');
      expect(response.clearCookie).toHaveBeenCalledTimes(1);
    });

    it('only clears the cookie when none was sent', async () => {
      const controller = createController('development');

      await controller.logout(requestWith({}), asResponse());

      expect(authService.logout).not.toHaveBeenCalled();
      expect(response.clearCookie).toHaveBeenCalledTimes(1);
    });
  });

  describe('me', () => {
    it('returns the profile of the authenticated user', async () => {
      const profile = { id: 'user-id', email: 'jane@example.com' };
      authService.getProfile.mockResolvedValue(profile);
      const controller = createController('development');

      await expect(controller.me(profile)).resolves.toBe(profile);
      expect(authService.getProfile).toHaveBeenCalledWith('user-id');
    });
  });
});
