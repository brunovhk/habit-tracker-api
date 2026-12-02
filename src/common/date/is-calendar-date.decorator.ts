import { ValidateBy, ValidationOptions } from 'class-validator';
import { isCalendarDate } from './local-date';

export function IsCalendarDate(options?: ValidationOptions): PropertyDecorator {
  return ValidateBy(
    {
      name: 'isCalendarDate',
      validator: {
        validate: isCalendarDate,
        defaultMessage: (args) =>
          `${args?.property} must be an existing date in YYYY-MM-DD format`,
      },
    },
    options,
  );
}
