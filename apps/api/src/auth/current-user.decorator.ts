import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { JwtPayload } from './auth.schemas.js';
import type { AuthenticatedRequest } from './jwt-auth.guard.js';

/** The payload of the access token checked by `JwtAuthGuard`. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): JwtPayload =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().user,
);
