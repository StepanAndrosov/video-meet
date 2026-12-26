// Same rules as updateProfileSchema in apps/api/src/users/users.schemas.ts
export const NAME_MAX = 64;

// Control characters and line breaks; bidi embeddings, overrides and isolates
const FORBIDDEN_CHARACTER = /[\p{Cc}\u2028\u2029\u202A-\u202E\u2066-\u2069]/u;

const VISIBLE_CHARACTER =
  /[^\p{Default_Ignorable_Code_Point}\p{White_Space}\p{C}]/u;

/** An empty name is valid: it clears the name, and the login is shown instead. */
export function validateName(value: string): string | null {
  if (FORBIDDEN_CHARACTER.test(value)) {
    return 'Remove line breaks, tabs and other hidden characters';
  }
  const name = value.trim();
  if (name !== '' && !VISIBLE_CHARACTER.test(name)) {
    return 'Name must contain at least one visible character';
  }
  // In code points, like the API: `length` counts an emoji as two
  if ([...name].length > NAME_MAX) {
    return `Name must be at most ${NAME_MAX} characters`;
  }
  return null;
}
