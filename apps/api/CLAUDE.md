@AGENTS.md

# @video-meet/api

NestJS 12 backend (ESM, TypeScript strict) in the `video-meet` npm-workspaces monorepo. Listens on http://localhost:3001; the frontend is `apps/web` on http://localhost:3000. Structure, modules and the CQRS conventions are in `AGENTS.md` above; routes and env variables in `README.md`.

## Commands

Run from `apps/api`, or from the repo root with `-w @video-meet/api`:

```bash
npm run dev        # nest start --watch
npm run typecheck  # tsc --noEmit
npm run lint       # ESLint + Prettier (lint:fix to fix)
npm test           # Vitest unit tests, src/**/*.spec.ts
npm run test:e2e   # Vitest e2e tests, test/*.e2e-spec.ts: need Postgres, applied migrations, MinIO and Redis
npm run test:cov   # unit tests with coverage
```

Before finishing a change, run `typecheck`, `lint` and `test`; run `test:e2e` when routes or handlers change. Postgres, MinIO and Redis for e2e: `npm run db:up` and `npm run db:migrate` from the repo root. How tests are written: `AGENTS.md`, section Tests.

Dependencies: install from the repo root with `npm install <pkg> -w @video-meet/api` (one `package-lock.json` at the root). Check for a first-party `@nestjs/*` package first (list in `AGENTS.md`) and match its major version to `@nestjs/core`.

## Adding a feature

1. Zod schema and DTO type in `<module>.schemas.ts`.
2. A command (writes, actions) or a query (reads) in `commands/` or `queries/`: the message class extending `Command<Result>` / `Query<Result>` (call `super()`), and its handler with `@CommandHandler` / `@QueryHandler`.
3. Add the handler to the module's `providers`. A new module goes into `AppModule.imports`, otherwise `CqrsModule` never sees its handlers and `execute()` throws `CommandHandlerNotFoundException`.
4. Controller: validate with `@Body({ schema })` / `@Param(name, { schema })`, then `commandBus.execute(...)` / `queryBus.execute(...)`. Protected routes use `@UseGuards(JwtAuthGuard)` and `@CurrentUser()` (the module imports `AuthModule`).
5. Unit test the handler beside it (`*.handler.spec.ts`), e2e test the route in `test/`.
6. Update `AGENTS.md` (structure, CQRS) and `README.md` (routes, env) in the same change.

## Gotchas

- Relative imports end in `.js`, also in tests; Prisma types come from `../generated/prisma/client.js`. After editing `prisma/schema.prisma` run `npm run prisma:migrate`, which also regenerates the client.
- ESLint enables the type-checked `no-unsafe-*` rules in tests too: type `vi.fn<...>()` mocks and the arguments of `mockImplementation`, and cast stubs with `as unknown as PrismaService` / `QueryBus`.
- `main.ts` reads `PORT` and `WEB_ORIGIN` from `process.env`; `src/config/env.ts` validates the rest (`DATABASE_URL`, `JWT_*`, `STORAGE_*`, `RECORDING_*`, `REDIS_URL`), so the app, and every e2e suite, fails to start without the storage variables in `.env`. A new required variable goes into `env.ts`, `.env.example` and the README table.
- Errors thrown in a handler reach the client as they are: throw Nest HTTP exceptions, and map another module's domain errors (e.g. `LoginTakenError`) in the calling handler.
- Do not leak `passwordHash`: `GetUserByLoginQuery` returns the whole `User` for auth only; responses are built explicitly (`toMeetingResponse`, `AccessTokenIssuer`).
