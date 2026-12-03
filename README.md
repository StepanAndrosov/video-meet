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
npm run dev          # web + api together
npm run dev:web      # only web
npm run dev:api      # only api
```

## Scripts (root)

- `npm run build` — build all apps
- `npm run lint` / `npm run lint:fix` — ESLint in all apps
- `npm run typecheck` — TypeScript check in all apps
- `npm test` — tests in all apps
- `npm run format` / `npm run format:check` — Prettier for the whole repo
- `npm run db:up` / `npm run db:down` / `npm run db:logs` — start, stop, tail logs of Postgres (`db:down` keeps the data; `docker compose down -v` deletes it)

## Database

Credentials default to `video_meet` / `video_meet`, database `video_meet`:
`postgresql://video_meet:video_meet@localhost:5432/video_meet`.

To change them, copy `.env.example` to `.env` (`POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT`); Docker Compose reads it automatically. Changing the user or password after the first start requires recreating the volume. The API does not connect to the database yet.

Run a script in one app: `npm run <script> -w @video-meet/api`.
