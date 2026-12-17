import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard.js';

/** Starts of an upload allowed per user in `UPLOAD_START_TTL_MS`. */
export const UPLOAD_START_LIMIT = 10;
export const UPLOAD_START_TTL_MS = 60 * 60 * 1000;

/**
 * Counts requests per user instead of per IP, so it has to run after
 * `JwtAuthGuard`, which sets `request.user`. Over the limit it answers `429`.
 */
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  protected getTracker(request: Record<string, unknown>): Promise<string> {
    return Promise.resolve(
      (request as unknown as AuthenticatedRequest).user.sub,
    );
  }
}
