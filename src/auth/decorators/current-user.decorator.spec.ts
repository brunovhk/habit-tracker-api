import { randomUUID } from 'node:crypto';
import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import type { AuthenticatedRequest } from '../interfaces/authenticated-user.interface';
import { getCurrentUser } from './current-user.decorator';

function createContext(request: AuthenticatedRequest): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

describe('getCurrentUser', () => {
  it('returns the user attached by the guard', () => {
    const user = { id: randomUUID(), email: 'jane@example.com' };

    expect(
      getCurrentUser(undefined, createContext({ headers: {}, user })),
    ).toBe(user);
  });

  it('refuses a request without a user', () => {
    expect(() =>
      getCurrentUser(undefined, createContext({ headers: {} })),
    ).toThrow(UnauthorizedException);
  });
});
