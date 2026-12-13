import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { AccessTokenResponseDto } from '../src/auth/dto/access-token-response.dto';
import { configureHttp } from '../src/config/http.config';
import { createValidationPipe } from '../src/config/validation-pipe.config';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Auth (e2e)', () => {
  let app: INestApplication<App>;
  const emailDomain = `${randomUUID()}.example.com`;
  const password = randomUUID();

  const post = (path: string, body: object): request.Test =>
    request(app.getHttpServer()).post(path).send(body);

  const register = async (name: string): Promise<string> => {
    const email = `${name}@${emailDomain}`;
    await post('/auth/register', { email, password }).expect(201);
    return email;
  };

  interface Session {
    accessToken: string;
    /** The `Cookie` request header carrying the refresh token. */
    cookie: string;
  }

  /** Extracts the refresh cookie a response set, e.g. `refresh_token=abc`. */
  const refreshCookieOf = (response: request.Response): string => {
    const header = response.get('Set-Cookie');
    const cookie = header?.find((value) => value.startsWith('refresh_token='));
    if (!cookie) {
      throw new Error('The response did not set the refresh cookie');
    }
    return cookie;
  };

  const toSession = (response: request.Response): Session => ({
    accessToken: (response.body as AccessTokenResponseDto).accessToken,
    cookie: refreshCookieOf(response).split(';')[0] ?? '',
  });

  const login = async (email: string): Promise<Session> =>
    toSession(await post('/auth/login', { email, password }).expect(200));

  const refresh = (cookie?: string): request.Test => {
    const test = request(app.getHttpServer()).post('/auth/refresh');
    return cookie ? test.set('Cookie', cookie) : test;
  };

  const logout = (cookie?: string): request.Test => {
    const test = request(app.getHttpServer()).post('/auth/logout');
    return cookie ? test.set('Cookie', cookie) : test;
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureHttp(app);
    app.useGlobalPipes(createValidationPipe());
    await app.init();
  });

  afterAll(async () => {
    await app
      .get(PrismaService)
      .user.deleteMany({ where: { email: { endsWith: emailDomain } } });
    await app.close();
  });

  it('registers a user without exposing the password hash', async () => {
    const response = await post('/auth/register', {
      email: `  Jane@${emailDomain.toUpperCase()} `,
      password,
      name: 'Jane',
      timezone: 'America/Sao_Paulo',
    }).expect(201);

    expect(response.body).toMatchObject({
      email: `jane@${emailDomain}`,
      name: 'Jane',
      timezone: 'America/Sao_Paulo',
    });
    expect(response.body).not.toHaveProperty('passwordHash');
  });

  it('rejects a duplicate email with 409', async () => {
    const email = await register('duplicate');

    await post('/auth/register', { email, password }).expect(409);
  });

  it.each([
    { email: 'not-an-email' },
    { password: 'short' },
    { timezone: 'Mars/Olympus' },
    { timezone: null },
    { isAdmin: true },
  ])('rejects an invalid registration payload %j', async (override) => {
    await post('/auth/register', {
      email: `invalid@${emailDomain}`,
      password,
      ...override,
    }).expect(400);
  });

  it('rejects wrong credentials with 401', async () => {
    const email = await register('wrong');

    await post('/auth/login', { email, password: randomUUID() }).expect(401);
    await post('/auth/login', {
      email: `nobody@${emailDomain}`,
      password,
    }).expect(401);
  });

  it('sets the refresh token as a strict HttpOnly cookie, not in the body', async () => {
    const email = await register('cookie');
    const response = await post('/auth/login', { email, password }).expect(200);

    expect(Object.keys(response.body as object)).toEqual(['accessToken']);
    const cookie = refreshCookieOf(response);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(cookie).toMatch(/Path=\/auth/);
    expect(cookie).not.toMatch(/Secure/i);
  });

  it('rotates refresh tokens and ends all sessions on reuse', async () => {
    const first = await login(await register('rotate'));
    const response = await refresh(first.cookie).expect(200);
    const second = toSession(response);

    expect(second.cookie).not.toBe(first.cookie);
    await refresh(first.cookie).expect(401);
    await refresh(second.cookie).expect(401);
  });

  it('answers 401 without a refresh cookie and clears a rejected one', async () => {
    await refresh().expect(401);

    const response = await refresh('refresh_token=unknown').expect(401);
    expect(refreshCookieOf(response)).toMatch(/refresh_token=;/);
  });

  it('lets only one of two concurrent refreshes succeed', async () => {
    const { cookie } = await login(await register('race'));

    const responses = await Promise.all([refresh(cookie), refresh(cookie)]);

    expect(responses.map((response) => response.status).sort()).toEqual([
      200, 401,
    ]);
  });

  it('revokes the refresh token and clears the cookie on logout', async () => {
    const session = await login(await register('logout'));

    const response = await logout(session.cookie).expect(204);

    expect(refreshCookieOf(response)).toMatch(/refresh_token=;/);
    await refresh(session.cookie).expect(401);
  });

  it('answers 204 on logout without a cookie or with an unknown token', async () => {
    await logout().expect(204);
    await logout('refresh_token=unknown').expect(204);
  });

  it('returns the signed-in user from /auth/me', async () => {
    const email = await register('me');
    const { accessToken } = await login(email);

    const response = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(response.body).toMatchObject({ email });
    expect(response.body).not.toHaveProperty('passwordHash');
    await request(app.getHttpServer()).get('/auth/me').expect(401);
  });
});
