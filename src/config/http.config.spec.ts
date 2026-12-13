import { parseCorsOrigins } from './http.config';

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
