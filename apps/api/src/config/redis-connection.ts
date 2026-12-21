import type { ConnectionOptions } from 'bullmq';

/** BullMQ connection options from a `redis://` or `rediss://` URL. */
export function redisConnection(url: string): ConnectionOptions {
  const { protocol, hostname, port, username, password, pathname } = new URL(
    url,
  );
  const db = Number(pathname.slice(1));
  return {
    host: hostname,
    port: port ? Number(port) : 6379,
    username: username ? decodeURIComponent(username) : undefined,
    password: password ? decodeURIComponent(password) : undefined,
    db: Number.isInteger(db) ? db : 0,
    tls: protocol === 'rediss:' ? {} : undefined,
  };
}
