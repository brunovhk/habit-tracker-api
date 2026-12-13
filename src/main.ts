import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureHttp } from './config/http.config';
import { setupSwagger } from './config/swagger.config';
import { createValidationPipe } from './config/validation-pipe.config';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);

  configureHttp(app);
  app.useGlobalPipes(createValidationPipe());
  app.enableShutdownHooks();
  setupSwagger(app);

  const configService = app.get(ConfigService);
  const port = configService.getOrThrow<number>('PORT');

  await app.listen(port);
  Logger.log(`Application listening on port ${port}`, 'Bootstrap');
}

void bootstrap();
