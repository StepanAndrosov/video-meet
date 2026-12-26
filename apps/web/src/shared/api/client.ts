import { API_URL } from '@/shared/config';
import { getAccessToken } from './access-token';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function request<T>(path: string, init: RequestInit): Promise<T> {
  const response = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init.headers },
  });
  const body: unknown = await response.json().catch((error: unknown) => {
    // An empty body is fine; one cut off by an abort or a lost connection is
    // not a result. The status of a failed response matters more than its body.
    if (response.ok && !(error instanceof SyntaxError)) throw error;
    return null;
  });
  if (!response.ok) {
    const message =
      body && typeof body === 'object' && 'message' in body
        ? String(body.message)
        : response.statusText;
    throw new ApiError(response.status, message);
  }
  return body as T;
}

/** `request` with `Authorization: Bearer <stored token>`; `401` without a token. */
export function authRequest<T>(path: string, init: RequestInit): Promise<T> {
  const token = getAccessToken();
  if (!token) {
    return Promise.reject(new ApiError(401, 'Not signed in'));
  }
  return request(path, {
    ...init,
    headers: { ...init.headers, Authorization: `Bearer ${token}` },
  });
}
