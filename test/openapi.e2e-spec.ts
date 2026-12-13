import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../src/app.module';
import { setupSwagger } from '../src/config/swagger.config';

interface Operation {
  security?: Record<string, string[]>[];
  responses: Record<
    string,
    { content?: { 'application/json'?: { schema?: { $ref?: string } } } }
  >;
}

interface OpenApiDocument {
  paths: Record<string, Record<string, Operation>>;
}

const PUBLIC_OPERATIONS = ['get /', 'post /auth/register', 'post /auth/login'];

/** Authenticated by the refresh token cookie instead of a Bearer token. */
const COOKIE_OPERATIONS = ['post /auth/refresh', 'post /auth/logout'];

describe('OpenAPI document (e2e)', () => {
  let app: INestApplication<App>;
  let operations: [string, Operation][];

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    setupSwagger(app);
    await app.init();

    const response = await request(app.getHttpServer())
      .get('/docs-json')
      .expect(200);
    operations = Object.entries(
      (response.body as OpenApiDocument).paths,
    ).flatMap(([path, methods]) =>
      Object.entries(methods).map(
        ([method, operation]): [string, Operation] => [
          `${method} ${path}`,
          operation,
        ],
      ),
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it('serves Swagger UI', async () => {
    await request(app.getHttpServer()).get('/docs').expect(200);
  });

  it('requires Bearer auth, or the refresh cookie, on every non-public operation', () => {
    for (const [name, operation] of operations) {
      let expected: Array<Record<string, string[]>> | undefined = [
        { bearer: [] },
      ];
      if (PUBLIC_OPERATIONS.includes(name)) {
        expected = undefined;
      } else if (COOKIE_OPERATIONS.includes(name)) {
        expected = [{ refresh_token: [] }];
      }
      expect([name, operation.security]).toEqual([name, expected]);
    }
    expect(operations).toHaveLength(15);
  });

  it('describes every error response with the error schema', () => {
    for (const [name, operation] of operations) {
      for (const [status, response] of Object.entries(operation.responses)) {
        if (Number(status) >= 400) {
          expect([
            name,
            status,
            response.content?.['application/json']?.schema?.$ref,
          ]).toEqual([name, status, '#/components/schemas/ErrorResponseDto']);
        }
      }
    }
  });
});
