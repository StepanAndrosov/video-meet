import { Injectable } from '@nestjs/common';
import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
  type ScryptOptions,
} from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: ScryptOptions,
) => Promise<Buffer>;

const N = 2 ** 15;
const r = 8;
const p = 1;
const KEY_LENGTH = 64;
const SALT_LENGTH = 16;
// scrypt needs 128 * N * r bytes; the Node default limit (32 MiB) is too low.
const MAX_MEMORY = 128 * N * r * 2;

/**
 * Hashes passwords with scrypt. A hash is stored as
 * `scrypt$N$r$p$<salt base64>$<key base64>`, so its parameters can change later.
 */
@Injectable()
export class PasswordHasher {
  // Compared against when the user does not exist, so that an unknown login
  // takes as long as a wrong password.
  private readonly dummyHash = this.hash('dummy-password-for-timing');

  async hash(password: string): Promise<string> {
    const salt = randomBytes(SALT_LENGTH);
    const key = await scrypt(password, salt, KEY_LENGTH, {
      N,
      r,
      p,
      maxmem: MAX_MEMORY,
    });
    return [
      'scrypt',
      N,
      r,
      p,
      salt.toString('base64'),
      key.toString('base64'),
    ].join('$');
  }

  /** Pass `undefined` as the hash when there is no user: it still does the work. */
  async verify(password: string, hash: string | undefined): Promise<boolean> {
    const stored = hash ?? (await this.dummyHash);
    const [algorithm, n, rr, pp, saltB64, keyB64] = stored.split('$');
    if (algorithm !== 'scrypt' || !saltB64 || !keyB64) {
      return false;
    }
    const expected = Buffer.from(keyB64, 'base64');
    const params = { N: Number(n), r: Number(rr), p: Number(pp) };
    const actual = await scrypt(
      password,
      Buffer.from(saltB64, 'base64'),
      expected.length,
      {
        ...params,
        maxmem: 128 * params.N * params.r * 2,
      },
    );
    return hash !== undefined && timingSafeEqual(actual, expected);
  }
}
