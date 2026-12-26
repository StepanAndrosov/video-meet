import { authRequest } from '../client';

/** `ProfileResponse` in apps/api/src/users/users.schemas.ts */
export interface Profile {
  id: string;
  login: string;
  /** `null` when not set: the login is shown instead */
  name: string | null;
}

// Reading the profile waits for a save, so a hanging one must end
const SAVE_TIMEOUT_MS = 15_000;

// Settles with the last save, whether it succeeded or not
let lastSave: Promise<unknown> = Promise.resolve();

/**
 * Profile of the signed-in user. Waits for a save in progress: a page opened
 * right after "Save" would otherwise read, and keep showing, the old values.
 */
export async function getProfile(signal?: AbortSignal): Promise<Profile> {
  await lastSave;
  return authRequest('/users/me', { method: 'GET', signal });
}

/** Changes the signed-in user's name; an empty one clears it. */
export function updateProfile(changes: { name: string }): Promise<Profile> {
  const save = authRequest<Profile>('/users/me', {
    method: 'PATCH',
    body: JSON.stringify(changes),
    signal: AbortSignal.timeout(SAVE_TIMEOUT_MS),
  });
  lastSave = save.catch(() => undefined);
  return save;
}
