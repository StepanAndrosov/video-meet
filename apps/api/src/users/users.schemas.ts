import { z } from 'zod';

// Checked before trimming, which would silently drop a line break at the ends
const SINGLE_LINE = /^[^\p{Cc}\u2028\u2029]*$/u;

export const updateProfileSchema = z.object({
  // Empty clears the name. The length is in code points: `max` would count
  // an emoji as two characters.
  name: z
    .string()
    .regex(SINGLE_LINE)
    .trim()
    .refine((name) => [...name].length <= 64, {
      error: 'Too long: expected at most 64 characters',
    }),
});

export type UpdateProfileDto = z.infer<typeof updateProfileSchema>;

export interface ProfileResponse {
  id: string;
  login: string;
  /** `null` when not set: clients show the login instead */
  name: string | null;
}
