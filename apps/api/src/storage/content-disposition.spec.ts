import { contentDisposition } from './content-disposition.js';

describe('contentDisposition', () => {
  it('keeps an ASCII name in both parameters', () => {
    expect(contentDisposition('attachment', 'standup.mp4')).toBe(
      `attachment; filename="standup.mp4"; filename*=UTF-8''standup.mp4`,
    );
  });

  it('encodes a Cyrillic name and gives an ASCII fallback', () => {
    expect(contentDisposition('attachment', 'Встреча 12.12.mp4')).toBe(
      `attachment; filename="_______ 12.12.mp4"; filename*=UTF-8''%D0%92%D1%81%D1%82%D1%80%D0%B5%D1%87%D0%B0%2012.12.mp4`,
    );
  });

  it('drops accents in the fallback', () => {
    expect(contentDisposition('inline', 'résumé.mp3')).toMatch(
      /^inline; filename="resume\.mp3"; /,
    );
  });

  it('cannot be broken by quotes, backslashes or semicolons in the name', () => {
    const value = contentDisposition('attachment', 'a"b\\c;d\'e(1).mp4');

    expect(value).toBe(
      `attachment; filename="a_b_c;d'e(1).mp4"; filename*=UTF-8''a%22b%5Cc%3Bd%27e%281%29.mp4`,
    );
  });
});
