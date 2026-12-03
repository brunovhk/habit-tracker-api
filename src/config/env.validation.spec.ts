import { randomBytes } from 'node:crypto';
import { NodeEnvironment, validateEnvironment } from './env.validation';

describe('validateEnvironment', () => {
  const databaseUrl = 'postgresql://user:pass@localhost:5432/db';
  const required = {
    DATABASE_URL: databaseUrl,
    JWT_SECRET: randomBytes(32).toString('hex'),
  };

  it('returns typed configuration with defaults applied', () => {
    const config = validateEnvironment(required);

    expect(config.DATABASE_URL).toBe(databaseUrl);
    expect(config.PORT).toBe(3000);
    expect(config.NODE_ENV).toBe(NodeEnvironment.Development);
    expect(config.JWT_ACCESS_TTL_SECONDS).toBe(900);
    expect(config.REFRESH_TOKEN_TTL_DAYS).toBe(7);
    expect(config.AUTH_RATE_LIMIT).toBe(10);
    expect(config.AUTH_RATE_LIMIT_TTL_SECONDS).toBe(60);
  });

  it('converts PORT from string to number', () => {
    const config = validateEnvironment({
      ...required,
      PORT: '8080',
      NODE_ENV: 'production',
    });

    expect(config.PORT).toBe(8080);
    expect(config.NODE_ENV).toBe(NodeEnvironment.Production);
  });

  it('throws when DATABASE_URL is missing', () => {
    expect(() =>
      validateEnvironment({ JWT_SECRET: required.JWT_SECRET }),
    ).toThrow(/DATABASE_URL/);
  });

  it('throws when JWT_SECRET is missing or too short', () => {
    expect(() => validateEnvironment({ DATABASE_URL: databaseUrl })).toThrow(
      /JWT_SECRET/,
    );
    expect(() =>
      validateEnvironment({ ...required, JWT_SECRET: 'short' }),
    ).toThrow(/JWT_SECRET/);
  });

  it.each(['AUTH_RATE_LIMIT', 'AUTH_RATE_LIMIT_TTL_SECONDS'])(
    'throws when %s is not a positive integer',
    (name) => {
      expect(() => validateEnvironment({ ...required, [name]: '0' })).toThrow(
        new RegExp(name),
      );
    },
  );

  it('throws when NODE_ENV is not supported', () => {
    expect(() =>
      validateEnvironment({ ...required, NODE_ENV: 'staging' }),
    ).toThrow(/Invalid environment configuration/);
  });
});
