import type { INestApplication } from '@nestjs/common';
import { configureHttp, parseCorsOrigins } from './http.config';

describe('parseCorsOrigins', () => {
  it('returns no origins when the setting is missing or blank', () => {
    expect(parseCorsOrigins(undefined)).toEqual([]);
    expect(parseCorsOrigins('  ')).toEqual([]);
  });

  it('splits a comma-separated list and trims each origin', () => {
    expect(
      parseCorsOrigins('https://app.example.com, http://localhost:5173,'),
    ).toEqual(['https://app.example.com', 'http://localhost:5173']);
  });
});

describe('configureHttp', () => {
  const use = jest.fn();
  const enableCors = jest.fn();
  const buildApp = (corsOrigin: string | undefined): INestApplication =>
    ({
      get: (): { get: () => string | undefined } => ({
        get: (): string | undefined => corsOrigin,
      }),
      use,
      enableCors,
    }) as unknown as INestApplication;

  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('parses cookies and enables credentialed CORS for the configured origins', () => {
    configureHttp(buildApp('https://app.example.com, http://localhost:5173'));

    expect(use).toHaveBeenCalledTimes(1);
    expect(enableCors).toHaveBeenCalledWith({
      origin: ['https://app.example.com', 'http://localhost:5173'],
      credentials: true,
    });
  });

  it('leaves CORS disabled when no origin is configured', () => {
    configureHttp(buildApp(undefined));

    expect(use).toHaveBeenCalledTimes(1);
    expect(enableCors).not.toHaveBeenCalled();
  });
});
