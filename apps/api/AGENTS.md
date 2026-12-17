# AGENTS.md

## NestJS

This app's version of NestJS is likely newer than what you know. https://docs.nestjs.com/llms.txt indexes its documentation, with a markdown page per chapter.

The official NestJS agent skills are installed with `npx @nestjs/skills add --agent all`, which also updates them: the mistakes agents make in Nest apps, with recipes checked on the released packages. An agent loads a skill when a task matches it.

Nest has first-party packages for these, so check them before adding another library or writing your own:

- Databases: [`@nestjs/typeorm`](https://docs.nestjs.com/data/typeorm.md), [`@nestjs/drizzle`](https://docs.nestjs.com/data/drizzle.md), [`@nestjs/mongoose`](https://docs.nestjs.com/data/mongodb.md), [`@nestjs/sequelize`](https://docs.nestjs.com/data/sequelize.md).
- OpenAPI: [`@nestjs/swagger`](https://docs.nestjs.com/openapi/introduction.md). GraphQL: [`@nestjs/graphql`](https://docs.nestjs.com/graphql/quick-start.md). WebSockets: [`@nestjs/websockets`](https://docs.nestjs.com/websockets/gateways.md). Microservices: [`@nestjs/microservices`](https://docs.nestjs.com/microservices/basics.md).
- Sign-in: [`@nestjs/authentication`](https://docs.nestjs.com/security/authentication.md). Permissions: [`@nestjs/authorization`](https://docs.nestjs.com/security/authorization.md). Rate limiting: [`@nestjs/throttler`](https://docs.nestjs.com/security/rate-limiting.md).
- Configuration: [`@nestjs/config`](https://docs.nestjs.com/application/configuration.md). Caching: [`@nestjs/cache-manager`](https://docs.nestjs.com/data/caching.md). Health checks: [`@nestjs/terminus`](https://docs.nestjs.com/reliability/terminus.md). Events inside the app: [`@nestjs/event-emitter`](https://docs.nestjs.com/application/events.md).
- Email: [`@nestjs/mail`](https://docs.nestjs.com/application/mail.md). Files, S3 included: [`@nestjs/storage`](https://docs.nestjs.com/application/file-storage.md). Translations: [`@nestjs/i18n`](https://docs.nestjs.com/application/i18n.md).
- Retries, timeouts and circuit breakers: [`@nestjs/resilience`](https://docs.nestjs.com/reliability/resilience.md).
- Idempotency keys: [`@nestjs/idempotency`](https://docs.nestjs.com/reliability/idempotency.md). Transactional outbox: [`@nestjs/outbox`](https://docs.nestjs.com/reliability/outbox.md). Sending and receiving webhooks: [`@nestjs/webhooks`](https://docs.nestjs.com/http/webhooks.md).
- Queues: [`@nestjs/bullmq`](https://docs.nestjs.com/application/queues.md). Scheduled jobs: [`@nestjs/schedule`](https://docs.nestjs.com/application/task-scheduling.md).
- Running a scheduled job on one instance, and locks: [`@nestjs/locks`](https://docs.nestjs.com/reliability/locks.md). Processes that take days: [`@nestjs/workflows`](https://docs.nestjs.com/reliability/workflows.md).
- Language models, tools and agents: [`@nestjs/ai`](https://docs.nestjs.com/ai/overview.md). MCP servers: [`@nestjs/mcp`](https://docs.nestjs.com/mcp/overview.md).

Validation works with Zod, Valibot, ArkType or any other Standard Schema library, with no classes or decorator metadata: `StandardSchemaValidationPipe` with `@Body({ schema })` or `@Param('id', { schema })` (https://docs.nestjs.com/application/validation.md). `class-validator` still works, through `ValidationPipe`.

`NodeAdapter` from `@nestjs/platform-node` is the fastest HTTP adapter, ahead of Fastify (https://docs.nestjs.com/http/performance.md).

A route handler can return a web `Response`, a `ReadableStream` or an async generator, and Nest streams it as it's produced (https://docs.nestjs.com/http/streaming-responses.md).

Nest's packages are ESM only, and this project is ESM too: relative imports end in `.js`, `__dirname` doesn't exist (use `import.meta.dirname`), and tests run on Vitest, so mocks are `vi.fn()`, not `jest.fn()`.

In this project, `src/main.ts` creates the app and listens on `PORT` (3001 by default), and `src/app.module.ts` is the root module: it imports the feature modules and binds the global validation pipe; it has no controllers or providers of its own. Lint with `npm run lint` (ESLint + Prettier). Tests: see the Tests section below.

## Project structure

- `src/config/env.ts` — Zod schema for env variables, passed to `ConfigModule.forRoot({ validate })`. Inject `ConfigService<Env, true>` and read with `{ infer: true }`.
- `src/prisma/` — global `PrismaModule`; `PrismaService` extends the generated `PrismaClient` with the `@prisma/adapter-pg` adapter.
- `src/users/` — no HTTP routes and no exports: `CreateUserCommand` (throws `LoginTakenError` from `users.errors.ts` on a duplicate login), `GetUserByLoginQuery`, `UsersExistQuery`.
- `src/auth/` — `POST /auth/register` and `POST /auth/login` (`RegisterCommand`, `LoginCommand`), returning `{ accessToken }` (HS256 JWT via `@nestjs/jwt`, signed by `AccessTokenIssuer`). Passwords are hashed with scrypt from `node:crypto` (`PasswordHasher`). `JwtAuthGuard` checks `Authorization: Bearer <token>` and sets `request.user` to the token payload; `@CurrentUser()` reads it. Other modules import `AuthModule` to use the guard.
- `src/meetings/` — `POST /meetings` (`CreateMeetingCommand`), `GET /meetings` (`GetMeetingsQuery`), `GET /meetings/:id` (`GetMeetingQuery`), all behind `JwtAuthGuard`. A meeting is visible to its owner and its participants (`MeetingParticipant` join table); anyone else gets 404. Prisma `include`/`where` and the response mapping shared by the handlers are in `meeting.mapper.ts`.
- `src/storage/` — `StorageModule`: the S3-compatible bucket (MinIO locally) through `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner`. Handlers inject the abstract class `StorageService` (also the DI token), never the SDK; `S3StorageService` implements it: presigned `GET` with `Content-Disposition` (`content-disposition.ts`, RFC 6266/8187 for non-ASCII names), presigned multipart (create, sign `UploadPart` with the part's `Content-Length` in the signature, complete, abort, list), `headObject`, `deleteObject`. Any storage failure becomes `503`, except a multipart upload whose parts do not fit or that is gone: `completeMultipartUpload` then throws `MultipartUploadRejectedError`, which the handler maps to `400` / `409`. The client uses `forcePathStyle` and `requestChecksumCalculation: 'WHEN_REQUIRED'` (otherwise checksum parameters in presigned part URLs make browser uploads fail). The signature includes the host, so `STORAGE_ENDPOINT` must be the address the browser uses too; an API running inside Docker would need a second client for signing with the public address. Modules that need it import `StorageModule`.
- `src/recordings/` — `GET /meetings/:id/recording` (`GetRecordingQuery`), `POST /meetings/:id/recording` (`StartRecordingUploadCommand`: owner only, creates the row in `uploading`, the multipart upload and presigned part URLs; limited to 10 an hour per user: the handler counts a start after its checks in the `ThrottlerStorage` of `@nestjs/throttler` (in memory, no guard), so refused requests do not count; `429` over it), `POST /meetings/:id/recording/complete` (`CompleteRecordingUploadCommand`: completes the multipart upload, checks the object's size, sets `uploaded`) and `DELETE /meetings/:id/recording` (`DeleteRecordingCommand`: aborts the multipart upload or deletes the object, then the row) behind `JwtAuthGuard`. The file never passes through the API: the client `PUT`s the parts to the bucket. Accepted types and the part layout (10 MiB parts, used by start and complete alike) are in `recording-file.ts`; the response mapping in `recording.mapper.ts`. The meeting's recording (`MeetingRecording`, at most one per meeting, status enum `RecordingStatus`) with presigned `playbackUrl` / `downloadUrl` that live `RECORDING_URL_TTL_SECONDS`; `{ recording: null }` when there is none. Visibility is checked by `GetMeetingQuery` on the `QueryBus` (404 for others). Object keys are `meetings/<meetingId>/<recordingId>`; the file name from the user is stored in the row only.
- `scripts/` — manual tools run with `node` (type stripping, no build), linted with `src` and `test`, not compiled into `dist`: `upload-recording.ts` uploads a file through the API as the web client does and measures the API's memory.
- `src/generated/prisma/` — Prisma Client, generated; do not edit, import from `../generated/prisma/client.js`.

## CQRS

Business logic goes through `@nestjs/cqrs`, not services. `CqrsModule.forRoot()` in `AppModule` provides a global `CommandBus` and `QueryBus` and registers every `@CommandHandler` / `@QueryHandler` found in the imported modules.

- **Command** — changes state or performs an action (`POST`, `PUT`, `DELETE`, login). **Query** — reads, no side effects (`GET`).
- Layout per module: `commands/<name>.command.ts` + `commands/<name>.handler.ts`, `queries/<name>.query.ts` + `queries/<name>.handler.ts`. One handler per command/query, listed in the module's `providers`.
- A command/query extends `Command<Result>` / `Query<Result>` with `readonly` constructor fields, so `bus.execute()` infers the result type. The handler `implements ICommandHandler<XCommand>` / `IQueryHandler<XQuery>`.
- Controllers inject only `CommandBus` / `QueryBus`, validate the input with Zod and build the command from the DTO fields and `@CurrentUser()`.
- Handlers use `PrismaService` for their own module's tables. To reach another module, they execute that module's command/query on the bus and import only its message class (e.g. `CreateMeetingHandler` → `UsersExistQuery`); modules do not export handlers or services for that.
- Handlers throw Nest HTTP exceptions; a domain error from another module (`LoginTakenError`) is mapped to HTTP by the calling handler. Errors propagate through `execute()` unchanged.
- Unit-test a handler by constructing it with `vi.fn()` mocks of Prisma and the buses (see `*.handler.spec.ts`); HTTP behaviour is covered by the e2e tests (section Tests).

Database: Prisma 7 (`prisma/schema.prisma`, `prisma.config.ts`, migrations in `prisma/migrations`). After a schema change run `npm run prisma:migrate` (creates a migration and regenerates the client).

Validation: `StandardSchemaValidationPipe` is bound globally as `APP_PIPE` in `AppModule`, so it also applies in e2e tests; routes declare Zod schemas with `@Body({ schema })` and `@Param('id', { schema })`.

## Tests

Vitest 4 with `globals: true` (`describe`, `it`, `expect`, `vi` need no import). Two configs:

| Config                 | Files                               | Command            | Needs                                                                                    |
| ---------------------- | ----------------------------------- | ------------------ | ---------------------------------------------------------------------------------------- |
| `vitest.config.ts`     | `src/**/*.spec.ts`, beside the code | `npm test`         | nothing                                                                                  |
| `vitest.config.e2e.ts` | `test/*.e2e-spec.ts`                | `npm run test:e2e` | Postgres, applied migrations, `.env`; MinIO with the bucket for `recordings.e2e-spec.ts` |

Also `npm run test:watch`, `npm run test:cov` (V8 coverage into `coverage/`), `npm run test:debug` (inspector, files in series).

- **Unit** — a handler or helper built with `new`, no Nest testing module and no database: dependencies are `vi.fn()` stubs cast `as unknown as PrismaService` / `QueryBus` / …, reset in `beforeEach`. Existing: `auth/password-hasher.spec.ts`, `auth/commands/login.handler.spec.ts`, `auth/commands/register.handler.spec.ts`, `meetings/commands/create-meeting.handler.spec.ts`, `recordings/queries/get-recording.handler.spec.ts`, `recordings/commands/*.handler.spec.ts`, `recordings/recording-file.spec.ts`, `storage/s3-storage.service.spec.ts` (presigning runs offline with a real `S3Client`; calls go to a stubbed `send`), `storage/content-disposition.spec.ts`. A handler that uses storage gets a `vi.fn()` stub cast `as unknown as StorageService`.
- **E2E** — `test/auth.e2e-spec.ts`, `test/meetings.e2e-spec.ts`, `test/recordings.e2e-spec.ts`: the whole `AppModule` through `Test.createTestingModule`, `createNestApplication()` once per file (`beforeAll` / `afterAll`), requests with `supertest`. They use the database from `DATABASE_URL` in `apps/api/.env` (the dev database: nothing is cleaned up) and the real `JWT_SECRET`. `recordings.e2e-spec.ts` also uses the bucket from `STORAGE_*` (MinIO from `npm run db:up`; MinIO lists multipart uploads only by a whole key, not by a folder prefix): the `GET` cases write recording rows with Prisma and put files through `StorageService`; the upload cases `PUT` parts to the presigned URLs with `fetch`, as the browser does. Every test registers its own users with a `user-<uuid>` login, so tests do not depend on each other or on existing rows; keep it that way instead of truncating tables. `main.ts` is not run, so CORS and `PORT` are not part of e2e; the validation pipe is, because it is bound in `AppModule`.
- What to cover: a new handler gets a unit spec (success, each thrown exception, what it sends on the buses); a new or changed route gets e2e cases for the success status and body, `401` without a token, `400` on invalid input and the not-found / not-visible cases.
- When a task says how to test, follow it. When it says nothing, cover the behaviour you change with focused tests rather than adding broad e2e suites.
