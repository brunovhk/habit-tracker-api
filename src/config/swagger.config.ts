import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

export const SWAGGER_PATH = 'docs';
export const SWAGGER_JSON_PATH = 'docs-json';

/** Serves Swagger UI and the OpenAPI document; shared with the E2E tests. */
export function setupSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('Habit & Goal Tracking API')
    .setDescription(
      'Track goals with daily check-ins and timezone-aware streaks. ' +
        'Register, log in, then paste the `accessToken` into **Authorize**.',
    )
    .setVersion('1.0.1')
    .setLicense('MIT', 'https://opensource.org/license/mit')
    .addBearerAuth()
    .addCookieAuth('refresh_token')
    .build();

  SwaggerModule.setup(
    SWAGGER_PATH,
    app,
    () => SwaggerModule.createDocument(app, config),
    {
      jsonDocumentUrl: SWAGGER_JSON_PATH,
      swaggerOptions: { persistAuthorization: true },
    },
  );
}
