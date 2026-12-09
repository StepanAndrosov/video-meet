const STORAGE_KEY = 'accessToken';

export function saveAccessToken(token: string): void {
  localStorage.setItem(STORAGE_KEY, token);
}
