# video-meet

Monorepo on npm workspaces.

| App               | Path       | Stack   | Port |
| ----------------- | ---------- | ------- | ---- |
| `@video-meet/web` | `apps/web` | Next.js | 3000 |
| `@video-meet/api` | `apps/api` | NestJS  | 3001 |

Infrastructure (`docker-compose.yml`):

| Service      | Image                                      | Port                    | Data volume     |
| ------------ | ------------------------------------------ | ----------------------- | --------------- |
| `postgres`   | `postgres:19-alpine`                       | 5432                    | `postgres-data` |
| `minio`      | `pgsty/minio:RELEASE.2026-08-04T00-00-00Z` | 9000 (S3), 9001 (admin) | `minio-data`    |
| `minio-init` | `amazon/aws-cli:2.44.2`                    | —                       | —               |
| `redis`      | `redis:8.2-alpine`                         | 6379                    | `redis-data`    |

`minio` is the S3-compatible storage for meeting recordings (the upstream MinIO images are no longer published; this is a community build of the last release). `minio-init` runs once on every `db:up` (which waits for it): it creates the bucket and keeps it private, then exits. It also tries to set the bucket's CORS and lifecycle rules through the S3 API; MinIO implements neither, so the `minio` service covers them: `MINIO_API_CORS_ALLOW_ORIGIN` lets `WEB_ORIGIN` upload parts from the browser (`ETag` is exposed) and `MINIO_API_STALE_UPLOADS_EXPIRY` drops unfinished multipart uploads after 24 h.

`redis` holds the BullMQ queues of recording processing jobs and of the hourly cleanup of abandoned uploads, with append-only persistence so that queued jobs survive a restart.

## Getting started

Requires Docker (Docker Desktop) for the database, the file storage and the queue.

```bash
npm install
npm run db:up        # start Postgres, MinIO and Redis, create the bucket
cp apps/api/.env.example apps/api/.env
npm run db:migrate   # apply Prisma migrations
npm run dev          # web + api together
npm run dev:web      # only web
npm run dev:api      # only api
```

## Scripts (root)

- `npm run build` — build all apps
- `npm run lint` / `npm run lint:fix` — ESLint in all apps
- `npm run typecheck` — TypeScript check in all apps
- `npm test` — unit tests in all apps (Vitest; the API's e2e suite is `npm run test:e2e -w @video-meet/api`, see `apps/api/README.md`)
- `npm run format` / `npm run format:check` — Prettier for the whole repo
- `npm run db:up` / `npm run db:down` — start all services (Postgres, MinIO, Redis) and wait until they are healthy and the bucket is set up / stop them; `db:down` keeps the data, `docker compose down -v` deletes it
- `npm run db:logs` / `npm run storage:logs` / `npm run redis:logs` — tail logs of Postgres / MinIO and the bucket setup / Redis
- `npm run db:migrate` — `prisma migrate dev` in the API: apply migrations, create a new one after a schema change

## Git hooks

[Husky](https://typicode.github.io/husky/) installs the hooks on `npm install` (`prepare` script). `.husky/pre-commit` runs `npm run lint` and `npm test`; a failure aborts the commit. Skip it once with `git commit --no-verify`.

## Issue loop (Claude Code)

`.claude/hooks/stop.js` is a Claude Code `Stop` hook (enabled in `.claude/settings.json`): while the milestone has open issues, it does not let Claude stop and hands it the next issue, lowest number first. It needs an authenticated `gh`. `.claude/ralph.config.json` turns the loop on with `active: true` (off by default: the hook exits at once, without calling GitHub) and sets the exact `milestone` title (required), an optional `branch` (empty: the current one) and the `prompt`. `maxIterations` limits the issues handed out per session (a repeated attempt counts too) and `maxTurns` the model responses since the first of them; both are optional and checked only when Claude is about to stop, so an issue in progress is not cut off. When the last issue is closed, the hook asks Claude to push the branch and open a pull request into `baseBranch` (optional, `dev` by default), unless one is already open; the limits do not apply to this step. The loop also ends after 3 attempts at the same issue, or on an error. It affects only sessions started by the script below, which sets `RALPH_LOOP=1`; other Claude Code sessions in the repo stop as usual.

Start the loop with `node .claude/ralph-start.js`: it opens Claude Code with the `prompt` from the config (`{milestone}` and `{branch}` filled in) and exits with an error if `active` is off. Extra arguments are passed to `claude`, e.g. `--permission-mode auto`.

## Database

Credentials default to `video_meet` / `video_meet`, database `video_meet`:
`postgresql://video_meet:video_meet@localhost:5432/video_meet`.

To change them, copy `.env.example` to `.env` (`POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT`); Docker Compose reads it automatically. Changing the user or password after the first start requires recreating the volume. The API connects through Prisma with `DATABASE_URL` from `apps/api/.env`; see `apps/api/README.md`.

## File storage

MinIO serves the S3 API on http://localhost:9000 and the admin console on http://localhost:9001. Credentials default to `video_meet` / `video_meet_secret`, bucket `video-meet-recordings`; override them in `.env` (`MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD`, `MINIO_PORT`, `MINIO_CONSOLE_PORT`, `STORAGE_BUCKET`, `WEB_ORIGIN`) and keep the `STORAGE_*` variables in `apps/api/.env` in step. The bucket is private: files are reached only through presigned URLs issued by the API.

## Queue

Redis listens on `localhost:6379` (override the port with `REDIS_PORT` in `.env` and keep `REDIS_URL` in `apps/api/.env` in step). The API's BullMQ queues `recording-processing` and `recording-cleanup` (hourly job scheduler) live there; see `apps/api/README.md`.

Run a script in one app: `npm run <script> -w @video-meet/api`.
