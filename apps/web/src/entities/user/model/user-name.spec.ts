import { describe, expect, it } from 'vitest';
import { getDisplayName, getInitials } from './user-name';

describe('getDisplayName', () => {
  it('is the name when it is set', () => {
    expect(getDisplayName({ login: 'anna', name: 'Анна Петрова' })).toBe(
      'Анна Петрова',
    );
  });

  it.each([null, '', '  '])('is the login when the name is %j', (name) => {
    expect(getDisplayName({ login: 'admin', name })).toBe('admin');
  });
});

describe('getInitials', () => {
  it.each([
    ['Анна Петрова', 'АП'],
    ['анна петрова', 'АП'],
    ['Анна Мария Петрова', 'АМ'],
    ['  Анна   Петрова ', 'АП'],
    ['Анна', 'А'],
    // One visible character may take several code units
    ['😀 Smith', '😀S'],
    ['И\u0306ван Петров', 'И\u0306П'],
    // Invisible characters come along with pasted text
    ['\u200bAnna Smith', 'AS'],
    ['\u200b Anna Smith', 'AS'],
  ])('of the name %j are %j', (name, initials) => {
    expect(getInitials({ login: 'user', name })).toBe(initials);
  });

  it.each([null, '', '  '])(
    'are the first letter of the login when the name is %j',
    (name) => {
      expect(getInitials({ login: 'admin', name })).toBe('A');
    },
  );

  it('take one letter of a login without a name, whatever it contains', () => {
    expect(getInitials({ login: 'anna petrova', name: null })).toBe('A');
  });
});
