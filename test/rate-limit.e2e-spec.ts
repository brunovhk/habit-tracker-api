import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getOptionsToken } from '@nestjs/throttler';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureHttp } from '../src/config/http.config';
import { createValidationPipe } from '../src/config/validation-pipe.config';

describe('Authentication rate limit (e2e)', () => {
  const limit = 3;
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(getOptionsToken())
      .useValue({ throttlers: [{ limit, ttl: 60_000 }] })
      .compile();
    app = moduleFixture.createNestApplication();
    configureHttp(app);
    app.useGlobalPipes(createValidationPipe());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it.each([
    ['/auth/login', 400],
    ['/auth/register', 400],
    ['/auth/refresh', 401],
  ])('answers 429 once %s exceeds the limit', async (path, rejectedStatus) => {
    const attempt = (): request.Test =>
      request(app.getHttpServer()).post(path).send({});

    for (let index = 0; index < limit; index += 1) {
      await attempt().expect(rejectedStatus);
    }
    const blocked = await attempt().expect(429);
    expect(blocked.body).toMatchObject({ statusCode: 429 });
  });

  it('does not limit other routes', async () => {
    for (let index = 0; index <= limit; index += 1) {
      await request(app.getHttpServer()).get('/').expect(200);
      await request(app.getHttpServer()).post('/auth/logout').expect(204);
    }
  });
});
