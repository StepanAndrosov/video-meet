import { redisConnection } from './redis-connection.js';

describe('redisConnection', () => {
  it('reads host and port, with defaults for the rest', () => {
    expect(redisConnection('redis://localhost:6380')).toEqual({
      host: 'localhost',
      port: 6380,
      username: undefined,
      password: undefined,
      db: 0,
      tls: undefined,
    });
  });

  it('reads credentials, the database and TLS', () => {
    expect(redisConnection('rediss://app:p%40ss@redis.internal/2')).toEqual({
      host: 'redis.internal',
      port: 6379,
      username: 'app',
      password: 'p@ss',
      db: 2,
      tls: {},
    });
  });
});
