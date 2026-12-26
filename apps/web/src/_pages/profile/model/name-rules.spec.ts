import { describe, expect, it } from 'vitest';
import { validateName } from './name-rules';

// The same cases as in apps/api/src/users/users.schemas.spec.ts
describe('validateName', () => {
  it.each([
    ['a name with spaces around it', '  Анна Петрова  '],
    ['64 characters', 'a'.repeat(64)],
    ['64 emoji', '😀'.repeat(64)],
    ['64 characters with spaces around them', ` ${'a'.repeat(64)} `],
    ['an emoji joined by U+200D', '👩\u200d💻'],
    ['an empty name', ''],
    ['a name of spaces', '   '],
  ])('accepts %s', (_case, name) => {
    expect(validateName(name)).toBeNull();
  });

  it.each([
    ['65 characters', 'a'.repeat(65)],
    ['65 emoji', '😀'.repeat(65)],
  ])('rejects %s as too long', (_case, name) => {
    expect(validateName(name)).toBe('Name must be at most 64 characters');
  });

  it.each([
    ['a line break', 'Anna\nPetrova'],
    ['a line break at the end', 'Anna\n'],
    ['a Unicode line separator', 'Anna\u2028Petrova'],
    ['a tab', 'Anna\tPetrova'],
    ['a null character', 'Anna\u0000'],
    ['a right-to-left override', 'Anna\u202ePetrova'],
    ['a directional isolate', 'Anna\u2066Petrova'],
  ])('rejects %s', (_case, name) => {
    expect(validateName(name)).toBe(
      'Remove line breaks, tabs and other hidden characters',
    );
  });

  it.each([
    ['only a zero-width space', '\u200b'],
    ['only invisible characters and spaces', '\u200d \u2060'],
  ])('rejects %s', (_case, name) => {
    expect(validateName(name)).toBe(
      'Name must contain at least one visible character',
    );
  });
});
