import { describe, expect, it } from 'vitest';
import { getShownUser } from './shown-user';

describe('getShownUser', () => {
  it('is the loaded profile', () => {
    const profile = { id: '1', login: 'anna', name: 'Anna Petrova' };

    expect(getShownUser({ status: 'success', profile }, 'anna')).toEqual(
      profile,
    );
  });

  it('is the login from the token when the profile failed to load', () => {
    expect(getShownUser({ status: 'error' }, 'anna')).toEqual({
      login: 'anna',
      name: null,
    });
  });

  it('is unknown while the profile loads', () => {
    expect(getShownUser({ status: 'loading' }, 'anna')).toBeNull();
  });
});
