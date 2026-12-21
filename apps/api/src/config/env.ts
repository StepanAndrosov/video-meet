import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z.url(),
  JWT_SECRET: z.string().min(16),
  // A number of seconds or a string like 15m, 1h, 7d
  JWT_EXPIRES_IN: z
    .string()
    .regex(/^\d+(\s?(ms|s|m|h|d|w|y))?$/)
    .default('1h'),

  // S3-compatible storage (MinIO locally) for meeting recordings
  STORAGE_ENDPOINT: z.url(),
  STORAGE_REGION: z.string().min(1).default('us-east-1'),
  STORAGE_BUCKET: z.string().min(3),
  STORAGE_ACCESS_KEY: z.string().min(1),
  STORAGE_SECRET_KEY: z.string().min(1),
  // Lifetime of presigned recording URLs; FR-15 allows at most 15 minutes
  RECORDING_URL_TTL_SECONDS: z.coerce
    .number()
    .int()
    .min(1)
    .max(900)
    .default(900),
  // Largest recording accepted for upload (FR-4), 2 GiB by default
  RECORDING_MAX_SIZE_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .max(Number.MAX_SAFE_INTEGER)
    .default(2 * 1024 ** 3),
  // Uploads still `uploading` after this many hours are dropped (FR-19); above
  // the 6 h life of the part URLs, so no upload that can still finish is cut
  RECORDING_STALE_UPLOAD_HOURS: z.coerce
    .number()
    .int()
    .min(7)
    .max(24 * 30)
    .default(24),

  // Redis of the recording processing queue (BullMQ): redis://[user:password@]host:port[/db]
  REDIS_URL: z.url({ protocol: /^rediss?$/ }).default('redis://localhost:6379'),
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
