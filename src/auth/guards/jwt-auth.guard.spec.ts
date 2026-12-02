import { randomBytes, randomUUID } from 'node:crypto';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Public } from '../decorators/public.decorator';
import type { AuthenticatedRequest } from '../interfaces/authenticated-user.interface';
import { JwtAuthGuard } from './jwt-auth.guard';

class SampleController {
  @Public()
  open(this: void): void {}

  restricted(this: void): void {}
}

function createContext(
  handler: () => void,
  request: AuthenticatedRequest,
): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => SampleController,
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('JwtAuthGuard', () => {
  const jwtService = new JwtService({
    secret: randomBytes(32).toString('hex'),
  });
  const guard = new JwtAuthGuard(jwtService, new Reflector());
  const controller = new SampleController();
  const payload = { sub: randomUUID(), email: 'jane@example.com' };

  const activate = (authorization?: string): Promise<boolean> =>
    guard.canActivate(
      createContext(controller.restricted, { headers: { authorization } }),
    );

  it('allows public routes without a token', async () => {
    const context = createContext(controller.open, { headers: {} });

    await expect(guard.canActivate(context)).resolves.toBe(true);
  });

  it('attaches the user to the request for a valid token', async () => {
    const token = await jwtService.signAsync(payload);
    const request: AuthenticatedRequest = {
      headers: { authorization: `Bearer ${token}` },
    };

    await expect(
      guard.canActivate(createContext(controller.restricted, request)),
    ).resolves.toBe(true);
    expect(request.user).toEqual({ id: payload.sub, email: payload.email });
  });

  it.each([undefined, '', 'Bearer', 'Basic abc', 'Bearer a b'])(
    'rejects a missing or malformed header (%s)',
    async (header) => {
      await expect(activate(header)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    },
  );

  it('rejects an expired token', async () => {
    const token = await jwtService.signAsync(payload, { expiresIn: -10 });

    await expect(activate(`Bearer ${token}`)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects a token signed with another secret', async () => {
    const token = await jwtService.signAsync(payload, {
      secret: randomBytes(32).toString('hex'),
    });

    await expect(activate(`Bearer ${token}`)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects a signed token with an unexpected payload', async () => {
    const token = await jwtService.signAsync({ role: 'admin' });

    await expect(activate(`Bearer ${token}`)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
