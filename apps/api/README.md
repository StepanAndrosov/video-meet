# @video-meet/api

NestJS backend. Listens on `PORT` (default `3001`); CORS allows `WEB_ORIGIN` (default `http://localhost:3000`).

## Environment

Copy `.env.example` to `.env`. The app (`@nestjs/config`, validated in `src/config/env.ts`) and the Prisma CLI (`prisma.config.ts`) read it.

| Variable         | Required | Default                 | Purpose                                         |
| ---------------- | -------- | ----------------------- | ----------------------------------------------- |
| `PORT`           | no       | `3001`                  | HTTP port                                       |
| `WEB_ORIGIN`     | no       | `http://localhost:3000` | Allowed CORS origin                             |
| `DATABASE_URL`   | yes      |                         | Postgres connection string                      |
| `JWT_SECRET`     | yes      |                         | HS256 secret for access tokens, 16+ characters  |
| `JWT_EXPIRES_IN` | no       | `1h`                    | Token lifetime: seconds or `15m`, `1h`, `7d`... |

## Auth API

| Route                 | Body                  | Success               | Errors                                            |
| --------------------- | --------------------- | --------------------- | ------------------------------------------------- |
| `POST /auth/register` | `{ login, password }` | `201 { accessToken }` | `400` invalid body, `409` login taken             |
| `POST /auth/login`    | `{ login, password }` | `200 { accessToken }` | `400` invalid body, `401` wrong login or password |

Register: `login` 3–64 characters (trimmed), `password` 8–128. The token's payload is `{ sub: <user id>, login }`.

## Meetings API

Every route needs `Authorization: Bearer <accessToken>`, otherwise `401`.

| Route               | Body                            | Success         | Errors                                                  |
| ------------------- | ------------------------------- | --------------- | ------------------------------------------------------- |
| `POST /meetings`    | `{ title, date, participants }` | `201` meeting   | `400` invalid body or a participant that does not exist |
| `GET /meetings`     |                                 | `200` meeting[] |                                                         |
| `GET /meetings/:id` |                                 | `200` meeting   | `400` id is not a UUID, `404` not found or not visible  |

`title` 1–200 characters (trimmed); `date` ISO 8601 with a time zone; `participants` up to 100 user ids. A meeting is `{ id, title, date, ownerId, participants }`, with `date` in UTC; `participants` lists the invited users without the owner. A user sees the meetings they own or are invited to, earliest first.

## Architecture

Modules (`auth`, `users`, `meetings`) follow CQRS with `@nestjs/cqrs`: controllers send commands (writes, actions) and queries (reads) to `CommandBus` / `QueryBus`, and one handler per command or query does the work. Modules talk to each other only through these buses. Conventions: `AGENTS.md`, section CQRS.

| Module     | Commands            | Queries                        |
| ---------- | ------------------- | ------------------------------ |
| `auth`     | `Register`, `Login` |                                |
| `users`    | `CreateUser`        | `GetUserByLogin`, `UsersExist` |
| `meetings` | `CreateMeeting`     | `GetMeetings`, `GetMeeting`    |

## Database

Prisma 7 with the `pg` driver adapter. Schema: `prisma/schema.prisma`; migrations: `prisma/migrations`. The client is generated into `src/generated/prisma` (git-ignored) on `npm install`.

```bash
npm run dev        # watch mode
npm run build      # compile to dist/
npm run start:prod # run compiled build
npm run lint       # ESLint + Prettier
npm test           # Vitest unit tests, src/**/*.spec.ts
npm run test:e2e   # Vitest e2e tests, test/*.e2e-spec.ts (need Postgres and a migrated database)
npm run test:cov   # unit tests with V8 coverage into coverage/
npm run prisma:generate # regenerate the client after a schema change
npm run prisma:migrate  # prisma migrate dev: create and apply migrations
npm run prisma:deploy   # prisma migrate deploy: apply migrations (prod/CI)
npm run prisma:studio   # browse the database
```

## Tests

Vitest, two suites:

- **Unit** (`npm test`) — `src/**/*.spec.ts` beside the code: command handlers and `PasswordHasher` with `vi.fn()` stubs instead of Prisma and the buses. No database needed.
- **E2E** (`npm run test:e2e`) — `test/auth.e2e-spec.ts`, `test/meetings.e2e-spec.ts`: the full `AppModule` over HTTP with `supertest`, against the Postgres from `DATABASE_URL` in `.env`. Start it first from the repo root: `npm run db:up && npm run db:migrate`. Each test registers users with unique logins, so runs leave rows in the database but never collide.

Conventions and what to cover: `AGENTS.md`, section Tests.
