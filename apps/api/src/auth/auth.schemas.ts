import { z } from 'zod';

export const registerSchema = z.object({
  login: z.string().trim().min(3).max(64),
  password: z.string().min(8).max(128),
});

export type RegisterDto = z.infer<typeof registerSchema>;

// Login does not repeat the registration rules: a wrong value just fails with 401.
export const loginSchema = z.object({
  login: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(128),
});

export type LoginDto = z.infer<typeof loginSchema>;

export interface AuthTokenResponse {
  accessToken: string;
}

export interface JwtPayload {
  sub: string;
  login: string;
}
