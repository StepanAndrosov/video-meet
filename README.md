# video-meet

Monorepo on npm workspaces.

| App               | Path       | Stack   | Port |
| ----------------- | ---------- | ------- | ---- |
| `@video-meet/web` | `apps/web` | Next.js | 3000 |
| `@video-meet/api` | `apps/api` | NestJS  | 3001 |

Infrastructure (`docker-compose.yml`):

| Service    | Image                | Port | Data volume     |
| ---------- | -------------------- | ---- | --------------- |
| `postgres` | `postgres:19-alpine` | 5432 | `postgres-data` |

## Getting started

Requires Docker (Docker Desktop) for the database.

```bash
npm install
npm run db:up        # start Postgres and wait until it is healthy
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
- `npm test` — unit tests in all apps (only the API has tests; its e2e suite is `npm run test:e2e -w @video-meet/api`, see `apps/api/README.md`)
- `npm run format` / `npm run format:check` — Prettier for the whole repo
- `npm run db:up` / `npm run db:down` / `npm run db:logs` — start, stop, tail logs of Postgres (`db:down` keeps the data; `docker compose down -v` deletes it)
- `npm run db:migrate` — `prisma migrate dev` in the API: apply migrations, create a new one after a schema change

## Git hooks

[Husky](https://typicode.github.io/husky/) installs the hooks on `npm install` (`prepare` script). `.husky/pre-commit` runs `npm run lint` and `npm test`; a failure aborts the commit. Skip it once with `git commit --no-verify`.

## Database

Credentials default to `video_meet` / `video_meet`, database `video_meet`:
`postgresql://video_meet:video_meet@localhost:5432/video_meet`.

To change them, copy `.env.example` to `.env` (`POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT`); Docker Compose reads it automatically. Changing the user or password after the first start requires recreating the volume. The API connects through Prisma with `DATABASE_URL` from `apps/api/.env`; see `apps/api/README.md`.

Run a script in one app: `npm run <script> -w @video-meet/api`.
