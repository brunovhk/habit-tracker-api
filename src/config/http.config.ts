import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import cookieParser from 'cookie-parser';
import type { Application } from 'express';

/** Splits the comma-separated `CORS_ORIGIN` setting into trimmed origins. */
export function parseCorsOrigins(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

/** The value of Express's `trust proxy` setting. */
export type TrustProxySetting = boolean | number | string;

/**
 * Reads the `TRUST_PROXY` setting: a hop count becomes a number, `true` and
 * `false` become booleans and anything else (addresses, subnets) stays text.
 * Returns undefined when it is missing or blank, which trusts no proxy.
 */
export function parseTrustProxy(
  value: string | undefined,
): TrustProxySetting | undefined {
  const setting = value?.trim() ?? '';

  if (setting.length === 0) {
    return undefined;
  }
  if (setting === 'true') {
    return true;
  }
  if (setting === 'false') {
    return false;
  }

  return /^\d+$/.test(setting) ? Number(setting) : setting;
}

/**
 * Cookie parsing and CORS shared by the real server and the E2E tests. CORS is
 * only enabled for the configured origins, with credentials so the browser
 * sends the refresh cookie. `TRUST_PROXY` makes Express read the real client
 * address from `X-Forwarded-For`, which the rate limit relies on behind a proxy.
 */
export function configureHttp(app: INestApplication): void {
  const configService = app.get(ConfigService);
  const origins = parseCorsOrigins(configService.get<string>('CORS_ORIGIN'));

  const trustProxy = parseTrustProxy(configService.get<string>('TRUST_PROXY'));

  if (trustProxy !== undefined) {
    const express = app.getHttpAdapter().getInstance() as Application;
    express.set('trust proxy', trustProxy);
  }

  app.use(cookieParser());

  if (origins.length > 0) {
    app.enableCors({ origin: origins, credentials: true });
  }
}
