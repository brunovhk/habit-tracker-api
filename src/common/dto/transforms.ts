import { TransformFnParams } from 'class-transformer';

export function trimString(params: TransformFnParams): unknown {
  const value: unknown = params.value;
  return typeof value === 'string' ? value.trim() : value;
}

/** Converts only the literal strings `true` and `false` from a query string. */
export function parseBooleanString(params: TransformFnParams): unknown {
  const value: unknown = params.value;

  if (value === 'true') {
    return true;
  }
  return value === 'false' ? false : value;
}
