import { updateProfileSchema } from './users.schemas.js';

describe('updateProfileSchema', () => {
  const parse = (name: unknown) => updateProfileSchema.safeParse({ name });

  it.each([
    ['trims spaces around the name', '  Анна Петрова  ', 'Анна Петрова'],
    ['accepts 64 characters', 'a'.repeat(64), 'a'.repeat(64)],
    ['counts an emoji as one character', '😀'.repeat(64), '😀'.repeat(64)],
    ['counts the length after trimming', ` ${'a'.repeat(64)} `, 'a'.repeat(64)],
    ['accepts an emoji joined by U+200D', '👩\u200d💻', '👩\u200d💻'],
    ['accepts an empty name', '', ''],
    ['turns a name of spaces into an empty one', '   ', ''],
  ])('%s', (_case, name, expected) => {
    expect(parse(name).data).toEqual({ name: expected });
  });

  it.each([
    ['65 characters', 'a'.repeat(65)],
    ['65 emoji', '😀'.repeat(65)],
    ['a line break', 'Anna\nPetrova'],
    ['a line break at the end', 'Anna\n'],
    ['a Unicode line separator', 'Anna\u2028Petrova'],
    ['a tab', 'Anna\tPetrova'],
    ['a null character', 'Anna\u0000'],
    ['only a zero-width space', '\u200b'],
    ['only invisible characters and spaces', '\u200d \u2060'],
    ['a right-to-left override', 'Anna\u202ePetrova'],
    ['a directional isolate', 'Anna\u2066Petrova'],
    ['a missing value', undefined],
    ['a number', 123],
  ])('rejects %s', (_case, name) => {
    expect(parse(name).success).toBe(false);
  });

  it('drops an id sent with the name', () => {
    expect(updateProfileSchema.parse({ name: 'Anna', id: 'other' })).toEqual({
      name: 'Anna',
    });
  });
});
