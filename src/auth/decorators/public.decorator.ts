import { CustomDecorator, SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/** Marks a route as accessible without an access token. */
export const Public = (): CustomDecorator => SetMetadata(IS_PUBLIC_KEY, true);
