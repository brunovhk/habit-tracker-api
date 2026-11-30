import { ValidationPipe } from '@nestjs/common';

/**
 * Global validation pipe shared by the application bootstrap and E2E tests so
 * both run with identical request validation rules.
 */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
  });
}
