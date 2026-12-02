import { TransformFnParams } from 'class-transformer';

/** Trims and lowercases e-mail input so lookups are case-insensitive. */
export function normalizeEmail(params: TransformFnParams): unknown {
  const value: unknown = params.value;
  return typeof value === 'string' ? value.trim().toLowerCase() : value;
}
