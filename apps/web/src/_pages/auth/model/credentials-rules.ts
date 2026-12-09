// Same rules as registerSchema in apps/api/src/auth/auth.schemas.ts
export const LOGIN_MIN = 3;
export const LOGIN_MAX = 64;
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;

export function validateLogin(value: string): string | null {
  return value.trim().length < LOGIN_MIN
    ? `Login must be at least ${LOGIN_MIN} characters`
    : null;
}

export function validatePassword(value: string): string | null {
  return value.length < PASSWORD_MIN
    ? `Password must be at least ${PASSWORD_MIN} characters`
    : null;
}

export function validatePasswordConfirmation(
  value: string,
  password: string,
): string | null {
  return value !== password ? 'Passwords do not match' : null;
}
