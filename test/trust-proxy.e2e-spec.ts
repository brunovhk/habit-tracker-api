import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getOptionsToken } from '@nestjs/throttler';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { configureHttp } from '../src/config/http.config';
import { createValidationPipe } from '../src/config/validation-pipe.config';

describe('Rate limit behind a reverse proxy (e2e)', () => {
  const limit = 2;
  const previous = process.env.TRUST_PROXY;
  let app: INestApplication<App>;

  const login = (clientAddress: string): request.Test =>
    request(app.getHttpServer())
      .post('/auth/login')
      .set('X-Forwarded-For', clientAddress)
      .send({});

  async function start(trustProxy: string | undefined): Promise<void> {
    if (trustProxy === undefined) {
      delete process.env.TRUST_PROXY;
    } else {
      process.env.TRUST_PROXY = trustProxy;
    }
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
  }

  afterEach(async () => {
    await app.close();
  });

  afterAll(() => {
    if (previous === undefined) {
      delete process.env.TRUST_PROXY;
    } else {
      process.env.TRUST_PROXY = previous;
    }
  });

  it('counts each client separately when the proxy is trusted', async () => {
    await start('1');

    for (let index = 0; index < limit; index += 1) {
      await login('203.0.113.10').expect(400);
    }
    await login('203.0.113.10').expect(429);
    await login('203.0.113.11').expect(400);
  });

  it('shares one counter when no proxy is trusted', async () => {
    await start(undefined);

    for (let index = 0; index < limit; index += 1) {
      await login('203.0.113.10').expect(400);
    }
    await login('203.0.113.11').expect(429);
  });
});
