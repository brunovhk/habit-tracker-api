/**
 * Tokens issued on login and refresh. The access token goes into the response
 * body; the refresh token only travels in an HttpOnly cookie.
 */
export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}
