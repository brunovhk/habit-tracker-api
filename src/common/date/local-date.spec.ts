import {
  CALENDAR_MONTH_PATTERN,
  fromDatabaseDate,
  getLocalDate,
  getMonthBounds,
  isCalendarDate,
} from './local-date';

describe('local-date', () => {
  describe('getLocalDate', () => {
    it.each([
      ['2026-12-02T02:59:59Z', 'America/Sao_Paulo', '2026-12-01'],
      ['2026-12-02T03:00:00Z', 'America/Sao_Paulo', '2026-12-02'],
      ['2026-12-02T02:59:59Z', 'UTC', '2026-12-02'],
      ['2026-12-31T10:00:00Z', 'Pacific/Kiritimati', '2027-01-01'],
      ['2027-01-01T10:00:00Z', 'Pacific/Pago_Pago', '2026-12-31'],
      // Daylight saving time moves New York from UTC-5 to UTC-4.
      ['2026-03-08T04:30:00Z', 'America/New_York', '2026-03-07'],
      ['2026-03-09T04:30:00Z', 'America/New_York', '2026-03-09'],
    ])('resolves %s in %s as %s', (instant, timeZone, expected) => {
      expect(getLocalDate(new Date(instant), timeZone)).toBe(expected);
    });
  });

  describe('isCalendarDate', () => {
    it.each(['2026-12-02', '2028-02-29', '9999-12-31'])(
      'accepts %s',
      (value) => {
        expect(isCalendarDate(value)).toBe(true);
      },
    );

    it.each([
      '2026-02-29',
      '2026-02-30',
      '2026-13-01',
      '2026-00-10',
      '0000-01-01',
      '2026-1-5',
      '2026-12-02T00:00:00Z',
      '',
      20261202,
      null,
    ])('rejects %s', (value) => {
      expect(isCalendarDate(value)).toBe(false);
    });
  });

  describe('getMonthBounds', () => {
    it.each([
      ['2026-12', '2026-12-01', '2026-12-31'],
      ['2026-02', '2026-02-01', '2026-02-28'],
      ['2028-02', '2028-02-01', '2028-02-29'],
      ['9999-12', '9999-12-01', '9999-12-31'],
    ])('bounds %s', (month, first, last) => {
      const bounds = getMonthBounds(month);

      expect(fromDatabaseDate(bounds.first)).toBe(first);
      expect(fromDatabaseDate(bounds.last)).toBe(last);
    });
  });

  it.each(['2026-13', '2026-00', '2026-1', '0000-01', '2026-12-01'])(
    'rejects the month %s',
    (month) => {
      expect(CALENDAR_MONTH_PATTERN.test(month)).toBe(false);
    },
  );
});
