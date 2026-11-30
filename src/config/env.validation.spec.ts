import { NodeEnvironment, validateEnvironment } from './env.validation';

describe('validateEnvironment', () => {
  const databaseUrl = 'postgresql://user:pass@localhost:5432/db';

  it('returns typed configuration with defaults applied', () => {
    const config = validateEnvironment({ DATABASE_URL: databaseUrl });

    expect(config.DATABASE_URL).toBe(databaseUrl);
    expect(config.PORT).toBe(3000);
    expect(config.NODE_ENV).toBe(NodeEnvironment.Development);
  });

  it('converts PORT from string to number', () => {
    const config = validateEnvironment({
      DATABASE_URL: databaseUrl,
      PORT: '8080',
      NODE_ENV: 'production',
    });

    expect(config.PORT).toBe(8080);
    expect(config.NODE_ENV).toBe(NodeEnvironment.Production);
  });

  it('throws when DATABASE_URL is missing', () => {
    expect(() => validateEnvironment({})).toThrow(
      /Invalid environment configuration/,
    );
  });

  it('throws when NODE_ENV is not supported', () => {
    expect(() =>
      validateEnvironment({ DATABASE_URL: databaseUrl, NODE_ENV: 'staging' }),
    ).toThrow(/Invalid environment configuration/);
  });
});
