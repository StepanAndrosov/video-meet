import { request } from '../client';

export interface Credentials {
  login: string;
  password: string;
}

export interface AuthTokenResponse {
  accessToken: string;
}

export function register(credentials: Credentials): Promise<AuthTokenResponse> {
  return request('/auth/register', {
    method: 'POST',
    body: JSON.stringify(credentials),
  });
}

export function login(credentials: Credentials): Promise<AuthTokenResponse> {
  return request('/auth/login', {
    method: 'POST',
    body: JSON.stringify(credentials),
  });
}
