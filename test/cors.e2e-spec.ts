import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureHttp } from '../src/config/http.config';
import { createValidationPipe } from '../src/config/validation-pipe.config';

const ALLOWED_ORIGIN = 'https://app.example.com';

describe('CORS (e2e)', () => {
  let app: INestApplication<App>;
  const previousOrigin = process.env.CORS_ORIGIN;

  beforeAll(async () => {
    process.env.CORS_ORIGIN = ALLOWED_ORIGIN;
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    configureHttp(app);
    app.useGlobalPipes(createValidationPipe());
    await app.init();
  });

  afterAll(async () => {
    if (previousOrigin === undefined) {
      delete process.env.CORS_ORIGIN;
    } else {
      process.env.CORS_ORIGIN = previousOrigin;
    }
    await app.close();
  });

  it('allows credentialed requests from the configured origin', async () => {
    const response = await request(app.getHttpServer())
      .options('/auth/refresh')
      .set('Origin', ALLOWED_ORIGIN)
      .set('Access-Control-Request-Method', 'POST')
      .expect(204);

    expect(response.headers['access-control-allow-origin']).toBe(
      ALLOWED_ORIGIN,
    );
    expect(response.headers['access-control-allow-credentials']).toBe('true');
  });

  it('does not grant access to other origins', async () => {
    const response = await request(app.getHttpServer())
      .get('/')
      .set('Origin', 'https://evil.example.net')
      .expect(200);

    expect(response.headers['access-control-allow-origin']).toBeUndefined();
  });
});
