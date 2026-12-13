import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import cookieParser from 'cookie-parser';

/** Splits the comma-separated `CORS_ORIGIN` setting into trimmed origins. */
export function parseCorsOrigins(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

/**
 * Cookie parsing and CORS shared by the real server and the E2E tests. CORS is
 * only enabled for the configured origins, with credentials so the browser
 * sends the refresh cookie.
 */
export function configureHttp(app: INestApplication): void {
  const configService = app.get(ConfigService);
  const origins = parseCorsOrigins(configService.get<string>('CORS_ORIGIN'));

  app.use(cookieParser());

  if (origins.length > 0) {
    app.enableCors({ origin: origins, credentials: true });
  }
}
