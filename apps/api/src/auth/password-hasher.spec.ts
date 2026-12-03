import { PasswordHasher } from './password-hasher.js';

describe('PasswordHasher', () => {
  const hasher = new PasswordHasher();

  it('does not store the password in plain text', async () => {
    const hash = await hasher.hash('S3cret-password!');

    expect(hash).not.toContain('S3cret-password!');
    expect(hash).toMatch(/^scrypt\$\d+\$\d+\$\d+\$[\w+/=]+\$[\w+/=]+$/);
  });

  it('uses a new salt for each hash', async () => {
    const [a, b] = await Promise.all([
      hasher.hash('S3cret-password!'),
      hasher.hash('S3cret-password!'),
    ]);

    expect(a).not.toBe(b);
  });

  it('accepts the right password', async () => {
    const hash = await hasher.hash('S3cret-password!');

    await expect(hasher.verify('S3cret-password!', hash)).resolves.toBe(true);
  });

  it('rejects a wrong password', async () => {
    const hash = await hasher.hash('S3cret-password!');

    await expect(hasher.verify('Wrong-password1', hash)).resolves.toBe(false);
  });

  it('rejects any password when there is no hash', async () => {
    await expect(
      hasher.verify('dummy-password-for-timing', undefined),
    ).resolves.toBe(false);
  });

  it('rejects a malformed hash', async () => {
    await expect(hasher.verify('S3cret-password!', 'not-a-hash')).resolves.toBe(
      false,
    );
  });
});
