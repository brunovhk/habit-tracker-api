import type { INestApplication } from '@nestjs/common';
import {
  configureHttp,
  parseCorsOrigins,
  parseTrustProxy,
} from './http.config';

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

describe('parseTrustProxy', () => {
  it('trusts no proxy when the setting is missing or blank', () => {
    expect(parseTrustProxy(undefined)).toBeUndefined();
    expect(parseTrustProxy('  ')).toBeUndefined();
  });

  it('reads booleans and hop counts', () => {
    expect(parseTrustProxy('true')).toBe(true);
    expect(parseTrustProxy('false')).toBe(false);
    expect(parseTrustProxy('1')).toBe(1);
    expect(parseTrustProxy(' 2 ')).toBe(2);
  });

  it('keeps addresses and subnets as text', () => {
    expect(parseTrustProxy('loopback, 172.16.0.0/12')).toBe(
      'loopback, 172.16.0.0/12',
    );
  });
});

describe('configureHttp', () => {
  const use = jest.fn();
  const enableCors = jest.fn();
  const set = jest.fn();
  const buildApp = (
    corsOrigin: string | undefined,
    trustProxy?: string,
  ): INestApplication =>
    ({
      get: (): { get: (key: string) => string | undefined } => ({
        get: (key: string): string | undefined =>
          key === 'TRUST_PROXY' ? trustProxy : corsOrigin,
      }),
      getHttpAdapter: (): { getInstance: () => { set: jest.Mock } } => ({
        getInstance: (): { set: jest.Mock } => ({ set }),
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

  it('trusts the configured proxy so the client address is read from X-Forwarded-For', () => {
    configureHttp(buildApp(undefined, '1'));

    expect(set).toHaveBeenCalledWith('trust proxy', 1);
  });

  it('leaves Express alone when TRUST_PROXY is not set', () => {
    configureHttp(buildApp(undefined));

    expect(set).not.toHaveBeenCalled();
  });
});
