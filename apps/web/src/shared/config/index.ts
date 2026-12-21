export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

/**
 * Largest recording the upload accepts, bytes: keep it equal to the API's
 * `RECORDING_MAX_SIZE_BYTES` (apps/api/src/config/env.ts), default 2 GiB.
 */
export const RECORDING_MAX_SIZE_BYTES =
  Number(process.env.NEXT_PUBLIC_RECORDING_MAX_SIZE_BYTES) ||
  2 * 1024 * 1024 * 1024;
