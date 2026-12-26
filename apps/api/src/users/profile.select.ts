import type { Prisma } from '../generated/prisma/client.js';

/** The columns of `ProfileResponse`: the password hash is never read. */
export const profileSelect = {
  id: true,
  login: true,
  name: true,
} satisfies Prisma.UserSelect;
