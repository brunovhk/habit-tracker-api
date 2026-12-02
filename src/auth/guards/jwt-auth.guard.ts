import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import type {
  AccessTokenPayload,
  AuthenticatedRequest,
} from '../interfaces/authenticated-user.interface';

function isAccessTokenPayload(value: unknown): value is AccessTokenPayload {
  return (
    typeof value === 'object' &&
    value !== null &&
    'sub' in value &&
    typeof value.sub === 'string' &&
    'email' in value &&
    typeof value.email === 'string'
  );
}

/**
 * Requires a valid `Authorization: Bearer <token>` header on every route that is
 * not explicitly marked with `@Public()`.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean | undefined>(
      IS_PUBLIC_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = this.extractBearerToken(request.headers.authorization);
    const payload = await this.verify(token);

    request.user = { id: payload.sub, email: payload.email };
    return true;
  }

  private extractBearerToken(header: string | undefined): string {
    const [scheme, token, ...rest] = header?.split(' ') ?? [];

    if (scheme?.toLowerCase() !== 'bearer' || !token || rest.length > 0) {
      throw new UnauthorizedException('Missing or malformed access token');
    }

    return token;
  }

  private async verify(token: string): Promise<AccessTokenPayload> {
    let payload: unknown;

    try {
      payload = await this.jwtService.verifyAsync<object>(token);
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }

    if (!isAccessTokenPayload(payload)) {
      throw new UnauthorizedException('Invalid or expired access token');
    }

    return payload;
  }
}
