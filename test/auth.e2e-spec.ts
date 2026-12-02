import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { AuthTokensResponseDto } from '../src/auth/dto/auth-tokens-response.dto';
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

  const login = async (email: string): Promise<AuthTokensResponseDto> => {
    const response = await post('/auth/login', { email, password }).expect(200);
    return response.body as AuthTokensResponseDto;
  };

  const logout = (accessToken: string, refreshToken: string): request.Test =>
    post('/auth/logout', { refreshToken }).set(
      'Authorization',
      `Bearer ${accessToken}`,
    );

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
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

  it('rotates refresh tokens and ends all sessions on reuse', async () => {
    const first = await login(await register('rotate'));
    const response = await post('/auth/refresh', {
      refreshToken: first.refreshToken,
    }).expect(200);
    const second = response.body as AuthTokensResponseDto;

    await post('/auth/refresh', { refreshToken: first.refreshToken }).expect(
      401,
    );
    await post('/auth/refresh', { refreshToken: second.refreshToken }).expect(
      401,
    );
  });

  it('lets only one of two concurrent refreshes succeed', async () => {
    const { refreshToken } = await login(await register('race'));

    const responses = await Promise.all([
      post('/auth/refresh', { refreshToken }),
      post('/auth/refresh', { refreshToken }),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([
      200, 401,
    ]);
  });

  it('requires an access token to log out', async () => {
    await post('/auth/logout', { refreshToken: randomUUID() }).expect(401);
  });

  it('revokes the refresh token on logout', async () => {
    const tokens = await login(await register('logout'));

    await logout(tokens.accessToken, tokens.refreshToken).expect(204);
    await post('/auth/refresh', { refreshToken: tokens.refreshToken }).expect(
      401,
    );
  });

  it("cannot revoke another user's refresh token", async () => {
    const owner = await login(await register('owner'));
    const intruder = await login(await register('intruder'));

    await logout(intruder.accessToken, owner.refreshToken).expect(204);
    await post('/auth/refresh', { refreshToken: owner.refreshToken }).expect(
      200,
    );
  });
});
