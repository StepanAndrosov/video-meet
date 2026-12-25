export interface UserName {
  login: string;
  /** `null` when not set: the login is shown instead */
  name: string | null;
}

/** What to call the user everywhere in the UI: the name or, without it, the login. */
export function getDisplayName({ login, name }: UserName): string {
  return name?.trim() || login;
}

/** First letters of the first two words of the name or, without it, of the login. */
export function getInitials({ login, name }: UserName): string {
  const words = name?.trim() ? name.trim().split(/\s+/).slice(0, 2) : [login];

  return words.map(getFirstLetter).join('').toUpperCase();
}

// By visible characters: `word[0]` would cut an emoji or drop a combining mark
const segmenter = new Intl.Segmenter();

function getFirstLetter(word: string): string {
  const [first] = segmenter.segment(word);

  return first?.segment ?? '';
}
