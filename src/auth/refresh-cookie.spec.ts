import type { Request, Response } from 'express';
import {
  clearRefreshCookie,
  readRefreshCookie,
  REFRESH_COOKIE_NAME,
  setRefreshCookie,
} from './refresh-cookie';

describe('refresh cookie', () => {
  const response = { cookie: jest.fn(), clearCookie: jest.fn() };
  const asResponse = (): Response => response as unknown as Response;

  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('sets an HttpOnly, SameSite=Strict cookie scoped to /auth', () => {
    setRefreshCookie(asResponse(), 'token', 7, true);

    expect(response.cookie).toHaveBeenCalledWith(REFRESH_COOKIE_NAME, 'token', {
      httpOnly: true,
      sameSite: 'strict',
      secure: true,
      path: '/auth',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
  });

  it('clears the cookie with the same scope it was set with', () => {
    clearRefreshCookie(asResponse(), false);

    expect(response.clearCookie).toHaveBeenCalledWith(REFRESH_COOKIE_NAME, {
      httpOnly: true,
      sameSite: 'strict',
      secure: false,
      path: '/auth',
    });
  });

  it.each([
    [{ [REFRESH_COOKIE_NAME]: 'abc' }, 'abc'],
    [{ [REFRESH_COOKIE_NAME]: '' }, undefined],
    [{ [REFRESH_COOKIE_NAME]: ['a'] }, undefined],
    [{}, undefined],
    [undefined, undefined],
  ])('reads %j from the request cookies as %s', (cookies, expected) => {
    expect(readRefreshCookie({ cookies } as unknown as Request)).toBe(expected);
  });
});
