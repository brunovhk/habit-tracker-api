import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { AccessTokenResponseDto } from '../../src/auth/dto/access-token-response.dto';
import { configureHttp } from '../../src/config/http.config';
import { createValidationPipe } from '../../src/config/validation-pipe.config';
import { PrismaService } from '../../src/prisma/prisma.service';

type Method = 'get' | 'post' | 'patch' | 'delete';

export interface TestUser {
  call(method: Method, path: string, body?: object): request.Test;
}

export interface TestContext {
  app: INestApplication<App>;
  prisma: PrismaService;
  createUser(timezone?: string): Promise<TestUser>;
  /** Removes every user created through this context and closes the app. */
  close(): Promise<void>;
}

export async function createTestContext(): Promise<TestContext> {
  const moduleFixture: TestingModule = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app: INestApplication<App> = moduleFixture.createNestApplication();
  configureHttp(app);
  app.useGlobalPipes(createValidationPipe());
  await app.init();

  const prisma = app.get(PrismaService);
  const emailDomain = `${randomUUID()}.example.com`;

  return {
    app,
    prisma,
    async createUser(timezone?: string): Promise<TestUser> {
      const credentials = {
        email: `${randomUUID()}@${emailDomain}`,
        password: randomUUID(),
      };
      await request(app.getHttpServer())
        .post('/auth/register')
        .send({ ...credentials, timezone })
        .expect(201);
      const response = await request(app.getHttpServer())
        .post('/auth/login')
        .send(credentials)
        .expect(200);
      const { accessToken } = response.body as AccessTokenResponseDto;

      return {
        call: (method, path, body): request.Test => {
          const test = request(app.getHttpServer())
            [method](path)
            .set('Authorization', `Bearer ${accessToken}`);
          return body ? test.send(body) : test;
        },
      };
    },
    async close(): Promise<void> {
      await prisma.user.deleteMany({
        where: { email: { endsWith: emailDomain } },
      });
      await app.close();
    },
  };
}
