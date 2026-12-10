const STORAGE_KEY = 'accessToken';
// `storage` fires only in other tabs; this event tells the current tab.
const CHANGE_EVENT = 'access-token-change';

/** Claims of the access token issued by `apps/api` (`JwtPayload` in auth.schemas.ts). */
export interface AccessTokenPayload {
  sub: string;
  login: string;
  /** Expiry, seconds since the epoch */
  exp?: number;
}

export function saveAccessToken(token: string): void {
  localStorage.setItem(STORAGE_KEY, token);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function getAccessToken(): string | null {
  return localStorage.getItem(STORAGE_KEY);
}

export function clearAccessToken(): void {
  localStorage.removeItem(STORAGE_KEY);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Calls `onChange` when the token is saved or cleared, in this tab or another. */
export function subscribeAccessToken(onChange: () => void): () => void {
  window.addEventListener('storage', onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

/**
 * Reads the token's claims without checking the signature (the API checks it).
 * Returns `null` for a malformed or expired token.
 */
export function readAccessToken(token: string): AccessTokenPayload | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const payload: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (
      !payload ||
      typeof payload !== 'object' ||
      !('sub' in payload) ||
      !('login' in payload) ||
      typeof payload.sub !== 'string' ||
      typeof payload.login !== 'string'
    ) {
      return null;
    }
    const exp =
      'exp' in payload && typeof payload.exp === 'number'
        ? payload.exp
        : undefined;
    if (exp !== undefined && exp * 1000 <= Date.now()) return null;
    return { sub: payload.sub, login: payload.login, exp };
  } catch {
    return null;
  }
}
