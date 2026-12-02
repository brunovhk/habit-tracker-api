/**
 * Pure helpers for calendar days. A local date is a `YYYY-MM-DD` string; in the
 * database it is stored as midnight UTC of that same calendar day.
 */

const CALENDAR_DATE_PATTERN = /^(?!0000)\d{4}-\d{2}-\d{2}$/;

export const CALENDAR_MONTH_PATTERN = /^(?!0000)\d{4}-(0[1-9]|1[0-2])$/;

/** Resolves the calendar day an instant falls on in an IANA timezone. */
export function getLocalDate(instant: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const part = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((candidate) => candidate.type === type)?.value ?? '';

  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function toDatabaseDate(localDate: string): Date {
  return new Date(`${localDate}T00:00:00.000Z`);
}

export function fromDatabaseDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** True only for days that exist, so `2026-02-30` is rejected. */
export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !CALENDAR_DATE_PATTERN.test(value)) {
    return false;
  }

  const date = toDatabaseDate(value);
  return !Number.isNaN(date.getTime()) && fromDatabaseDate(date) === value;
}

/** First and last day (inclusive) of a `YYYY-MM` month, as database dates. */
export function getMonthBounds(month: string): { first: Date; last: Date } {
  const first = toDatabaseDate(`${month}-01`);
  const last = new Date(first);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);

  return { first, last };
}
