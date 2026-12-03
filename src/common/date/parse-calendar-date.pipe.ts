import { BadRequestException, Injectable, PipeTransform } from '@nestjs/common';
import { isCalendarDate } from './local-date';

/** Validates a `YYYY-MM-DD` route parameter. */
@Injectable()
export class ParseCalendarDatePipe implements PipeTransform<unknown, string> {
  transform(value: unknown): string {
    if (!isCalendarDate(value)) {
      throw new BadRequestException(
        'date must be an existing date in YYYY-MM-DD format',
      );
    }
    return value;
  }
}
