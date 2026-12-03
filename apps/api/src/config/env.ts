import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z.url(),
  JWT_SECRET: z.string().min(16),
  // A number of seconds or a string like 15m, 1h, 7d
  JWT_EXPIRES_IN: z
    .string()
    .regex(/^\d+(\s?(ms|s|m|h|d|w|y))?$/)
    .default('1h'),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): Env {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    throw new Error(
      `Invalid environment variables:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}
