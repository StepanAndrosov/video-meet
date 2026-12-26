import type { ProfileState, UserName } from '@/entities/user';

/**
 * Whom the home page greets; `null` until it is known. Without the profile the
 * page still works, with the login from the token.
 */
export function getShownUser(
  profile: ProfileState,
  login: string,
): UserName | null {
  switch (profile.status) {
    case 'success':
      return profile.profile;
    case 'error':
      return { login, name: null };
    default:
      return null;
  }
}
