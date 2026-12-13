import type { CookieOptions, Request, Response } from 'express';

export const REFRESH_COOKIE_NAME = 'refresh_token';

/** The cookie is only ever needed by the /auth endpoints. */
const REFRESH_COOKIE_PATH = '/auth';
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

function baseOptions(secure: boolean): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'strict',
    secure,
    path: REFRESH_COOKIE_PATH,
  };
}

export function setRefreshCookie(
  response: Response,
  refreshToken: string,
  ttlDays: number,
  secure: boolean,
): void {
  response.cookie(REFRESH_COOKIE_NAME, refreshToken, {
    ...baseOptions(secure),
    maxAge: ttlDays * MILLISECONDS_PER_DAY,
  });
}

export function clearRefreshCookie(response: Response, secure: boolean): void {
  response.clearCookie(REFRESH_COOKIE_NAME, baseOptions(secure));
}

/** Reads the refresh token from the parsed cookies, ignoring non-string values. */
export function readRefreshCookie(request: Request): string | undefined {
  const cookies = request.cookies as Record<string, unknown> | undefined;
  const value = cookies?.[REFRESH_COOKIE_NAME];

  return typeof value === 'string' && value.length > 0 ? value : undefined;
}
