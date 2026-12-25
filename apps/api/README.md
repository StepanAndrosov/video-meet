# @video-meet/api

NestJS backend. Listens on `PORT` (default `3001`); CORS allows `WEB_ORIGIN` (default `http://localhost:3000`).

## Environment

Copy `.env.example` to `.env`. The app (`@nestjs/config`, validated in `src/config/env.ts`) and the Prisma CLI (`prisma.config.ts`) read it.

| Variable                       | Required | Default                  | Purpose                                                                                                                   |
| ------------------------------ | -------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| `PORT`                         | no       | `3001`                   | HTTP port                                                                                                                 |
| `WEB_ORIGIN`                   | no       | `http://localhost:3000`  | Allowed CORS origin                                                                                                       |
| `DATABASE_URL`                 | yes      |                          | Postgres connection string                                                                                                |
| `JWT_SECRET`                   | yes      |                          | HS256 secret for access tokens, 16+ characters                                                                            |
| `JWT_EXPIRES_IN`               | no       | `1h`                     | Token lifetime: seconds or `15m`, `1h`, `7d`...                                                                           |
| `STORAGE_ENDPOINT`             | yes      |                          | S3 endpoint, also used in presigned URLs the browser opens (`http://localhost:9000` for MinIO)                            |
| `STORAGE_REGION`               | no       | `us-east-1`              | S3 region                                                                                                                 |
| `STORAGE_BUCKET`               | yes      |                          | Bucket of recordings (`video-meet-recordings`, created by `minio-init`)                                                   |
| `STORAGE_ACCESS_KEY`           | yes      |                          | Storage access key                                                                                                        |
| `STORAGE_SECRET_KEY`           | yes      |                          | Storage secret key                                                                                                        |
| `RECORDING_URL_TTL_SECONDS`    | no       | `900`                    | Lifetime of presigned playback and download URLs, 1–900                                                                   |
| `RECORDING_MAX_SIZE_BYTES`     | no       | `2147483648`             | Largest recording accepted for upload, bytes (2 GiB)                                                                      |
| `RECORDING_STALE_UPLOAD_HOURS` | no       | `24`                     | Uploads still unfinished after this many hours are dropped by the hourly cleanup, 7–720 (above the 6 h life of part URLs) |
| `REDIS_URL`                    | no       | `redis://localhost:6379` | Redis of the BullMQ queues (processing, cleanup): `redis[s]://[user:password@]host:port[/db]`                             |

## Auth API

| Route                 | Body                  | Success               | Errors                                            |
| --------------------- | --------------------- | --------------------- | ------------------------------------------------- |
| `POST /auth/register` | `{ login, password }` | `201 { accessToken }` | `400` invalid body, `409` login taken             |
| `POST /auth/login`    | `{ login, password }` | `200 { accessToken }` | `400` invalid body, `401` wrong login or password |

Register: `login` 3–64 characters (trimmed), `password` 8–128. The token's payload is `{ sub: <user id>, login }`.

## Users API

Every route needs `Authorization: Bearer <accessToken>`, otherwise `401`; also `401` when the token's user no longer exists.

| Route             | Body       | Success       | Errors             |
| ----------------- | ---------- | ------------- | ------------------ |
| `GET /users/me`   |            | `200` profile |                    |
| `PATCH /users/me` | `{ name }` | `200` profile | `400` invalid body |

A profile is `{ id, login, name }` of the current user, who is taken from the token: an id in the body is ignored. `name` is the display name, up to 64 characters (trimmed; Unicode code points, so an emoji like 😀 counts as one), without line breaks, control characters and bidirectional formatting (U+202A–U+202E, U+2066–U+2069), not only of invisible characters, not unique. An empty string clears it; `name` is `null` when not set, and clients show the login instead.

## Meetings API

Every route needs `Authorization: Bearer <accessToken>`, otherwise `401`.

| Route               | Body                            | Success         | Errors                                                  |
| ------------------- | ------------------------------- | --------------- | ------------------------------------------------------- |
| `POST /meetings`    | `{ title, date, participants }` | `201` meeting   | `400` invalid body or a participant that does not exist |
| `GET /meetings`     |                                 | `200` meeting[] |                                                         |
| `GET /meetings/:id` |                                 | `200` meeting   | `400` id is not a UUID, `404` not found or not visible  |

`title` 1–200 characters (trimmed); `date` ISO 8601 with a time zone; `participants` up to 100 user ids. A meeting is `{ id, title, date, ownerId, participants }`, with `date` in UTC; `participants` lists the invited users without the owner. A user sees the meetings they own or are invited to, earliest first.

## Recordings API

Needs `Authorization: Bearer <accessToken>`, otherwise `401`. Every route answers `400` when the id is not a UUID, `404` when the meeting does not exist or the user may not see it, and `503` when the storage is unavailable.

| Route                                   | Body                                | Success                     | Errors                                                                                                      |
| --------------------------------------- | ----------------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `GET /meetings/:id/recording`           |                                     | `200 { recording }`         |                                                                                                             |
| `POST /meetings/:id/recording`          | `{ fileName, mimeType, size }`      | `201 { recording, upload }` | `400` invalid body, type or size; `403` not the owner; `409` recording exists; `429` over 10 starts an hour |
| `POST /meetings/:id/recording/complete` | `{ parts: [{ partNumber, etag }] }` | `200 { recording }`         | `400` parts or size do not match; `403` not the owner; `404` no recording; `409` not uploading              |
| `POST /meetings/:id/recording/retry`    |                                     | `200 { recording }`         | `403` not the owner; `404` no recording; `409` not `failed`                                                 |
| `DELETE /meetings/:id/recording`        |                                     | `204`                       | `403` not the owner; `404` no recording                                                                     |

`recording` is `null` when the meeting has no recording, so "no recording" (`200`) differs from "no access" (`404`). Otherwise it is `{ id, meetingId, uploadedById, fileName, mimeType, size, status, error, createdAt, updatedAt, playbackUrl, downloadUrl, urlsExpireAt }`: `status` is `uploading`, `uploaded`, `processing`, `ready` or `failed` (`error` holds the reason); `size` is in bytes. `playbackUrl` (`Content-Disposition: inline`) and `downloadUrl` (`attachment`, original file name) are presigned URLs of the private bucket that expire at `urlsExpireAt` (`RECORDING_URL_TTL_SECONDS`); request the route again for fresh ones. Both are `null` while the status is `uploading`. The owner and the participants of the meeting may read it.

Uploading: the file goes from the client straight to the bucket, never through the API. Only the owner of the meeting uploads, one recording per meeting.

1. `POST /meetings/:id/recording` with the file's name, MIME type and size in bytes. Accepted: `mp4`, `webm`, `mov`, `mp3`, `m4a`, `wav`, `ogg`, checked by extension and MIME type together; at most `RECORDING_MAX_SIZE_BYTES`. The answer holds the new recording (status `uploading`) and `upload: { partSize, parts: [{ partNumber, url }], urlsExpireAt }`: the file cut into parts of `partSize` bytes (10 MiB, the last part smaller), one presigned URL per part, valid for 6 hours. A user may start 10 uploads in a sliding hour; the 11th gets `429`. Only starts that pass the checks count: a `400`, `403`, `404` or `409` does not (`@nestjs/throttler` storage, per user, in the API's memory).
2. `PUT` each part's bytes to its `url` and keep the `ETag` response header (the bucket's CORS exposes it). Each URL is signed with the part's exact `Content-Length`, so the storage answers `403` to a body of another size and no more than the declared size can be uploaded.
3. `POST /meetings/:id/recording/complete` with every part and its `ETag`. The API completes the multipart upload, checks the object's size against the declared one and answers like `GET` with the status `uploaded`, and queues the recording for processing (see Processing). When the storage rejects the parts (`400`) the upload stays open and complete can be sent again; when the size differs (`400`) the file and the recording are dropped, so the upload starts over; complete is safe to repeat after a `5xx`: when the storage has already joined the parts, the retry finds the file and finishes. Only when neither the upload nor the file exists (`409`) delete the recording and start again.

`DELETE /meetings/:id/recording` cancels an upload in progress (aborts the multipart upload, dropping the uploaded parts) or deletes the recording and its file; the meeting can then get a new one. The file is deleted before the row: when the storage is unavailable (`503`) the recording stays and the request can be repeated.

## Processing

A completed recording goes `uploaded` → `processing` → `ready` or `failed` by itself; clients poll `GET /meetings/:id/recording`. The work runs in the BullMQ queue `recording-processing` (`@nestjs/bullmq`, `bullmq` with `ioredis`, Redis from `REDIS_URL`), one job per recording with the recording's id as job id, so a recording is never queued twice at once. A retry is the exception: it gets an id of its own (`<recordingId>-retry-<uuid>`), because the job that wrote `failed` is removed only after it returns and BullMQ ignores a job whose id still exists. A worker runs inside every API instance.

- For now processing is a stub (`StubRecordingProcessor`): the file must be in the bucket with the declared size, otherwise the recording is `failed` with the reason in `error` (`The file is missing from storage`, `The file has N bytes instead of M`). Real work (transcoding, transcription) replaces it behind `RecordingProcessor`.
- When processing throws (the storage is down), the job is tried 3 times with exponential backoff; after the last attempt the recording is `failed` (`Processing could not finish; try again later`).
- At start every API instance queues the recordings left `uploaded` or `processing` (a restart, a crash, Redis down at complete), so none stays stuck. When the queue is unreachable at complete, the answer is still `200` and the recording waits in `uploaded` for the next start.
- `POST /meetings/:id/recording/retry` (owner only) queues a `failed` recording again: it becomes `uploaded` without its `error` and answers like `GET`; any other status gets `409`, so two retries at once queue it once.
- `main.ts` enables shutdown hooks, so on `SIGTERM` / `SIGINT` the workers finish the current job and close.

## Cleanup of abandoned uploads

An upload that is never completed or cancelled (the tab was closed, the device went offline) would keep the meeting's recording slot and its parts in the bucket. Every hour the BullMQ job scheduler `stale-upload-cleanup` of the queue `recording-cleanup` runs `CleanUpStaleUploadsCommand`: each recording still `uploading` and created more than `RECORDING_STALE_UPLOAD_HOURS` ago is deleted (only if still `uploading`), then its multipart upload is aborted and any object deleted. Every instance upserts the same scheduler at start, and the scheduler makes one job per run, so the cleanup runs once even with several instances. A storage failure is logged with the key and upload id and does not stop the other recordings. A complete that comes after the row is gone answers `409` and deletes the file it made.

## Architecture

Modules (`auth`, `users`, `meetings`, `recordings`) follow CQRS with `@nestjs/cqrs`: controllers send commands (writes, actions) and queries (reads) to `CommandBus` / `QueryBus`, and one handler per command or query does the work. Modules talk to each other only through these buses. Conventions: `AGENTS.md`, section CQRS.

| Module       | Commands                                                                                                                                                                  | Queries                                      |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `auth`       | `Register`, `Login`                                                                                                                                                       |                                              |
| `users`      | `CreateUser`, `UpdateProfile`                                                                                                                                             | `GetProfile`, `GetUserByLogin`, `UsersExist` |
| `meetings`   | `CreateMeeting`                                                                                                                                                           | `GetMeetings`, `GetMeeting`                  |
| `recordings` | `StartRecordingUpload`, `CompleteRecordingUpload`, `DeleteRecording`, `ProcessRecording`, `RecoverRecordingProcessing`, `RetryRecordingProcessing`, `CleanUpStaleUploads` | `GetRecording`                               |

`storage` is not a CQRS module: `StorageModule` exports `StorageService`, the S3 bucket (MinIO locally, `@aws-sdk/client-s3`), which handlers of other modules inject.

## Database

Prisma 7 with the `pg` driver adapter. Tables: `users`, `meetings`, `meeting_participants`, `meeting_recordings`. Schema: `prisma/schema.prisma`; migrations: `prisma/migrations`. The client is generated into `src/generated/prisma` (git-ignored) on `npm install`.

```bash
npm run dev        # watch mode
npm run build      # compile to dist/
npm run start:prod # run compiled build
npm run lint       # ESLint + Prettier (src, test, scripts)
npm test           # Vitest unit tests, src/**/*.spec.ts
npm run test:e2e   # Vitest e2e tests, test/*.e2e-spec.ts (need Postgres, a migrated database, MinIO and Redis)
npm run test:cov   # unit tests with V8 coverage into coverage/
npm run prisma:generate # regenerate the client after a schema change
npm run prisma:migrate  # prisma migrate dev: create and apply migrations
npm run prisma:deploy   # prisma migrate deploy: apply migrations (prod/CI)
npm run prisma:studio   # browse the database
```

`scripts/upload-recording.ts` uploads a file through the running API as the web client would (start, `PUT` of the parts, 4 at a time with 3 attempts each, complete) for a new user and meeting; `--api-pid <pid>` reports how much the API process's memory grew meanwhile. A 1 GiB file grew it by about 3 MB, since the bytes go straight to the bucket.

```bash
node scripts/upload-recording.ts <file> [--api http://localhost:3001] [--mime video/mp4] [--api-pid <pid>]
```

## Tests

Vitest, two suites:

- **Unit** (`npm test`) — `src/**/*.spec.ts` beside the code: command and query handlers, `PasswordHasher` and the storage service with `vi.fn()` stubs instead of Prisma, the buses, the queue and the S3 calls. No database or Redis needed.
- **E2E** (`npm run test:e2e`) — `test/auth.e2e-spec.ts`, `test/users.e2e-spec.ts`, `test/meetings.e2e-spec.ts`, `test/recordings.e2e-spec.ts`, `test/recording-processing.e2e-spec.ts`: the full `AppModule` over HTTP with `supertest`, against the Postgres from `DATABASE_URL`, the bucket from `STORAGE_*` and the Redis from `REDIS_URL` in `.env`. Start them first from the repo root: `npm run db:up && npm run db:migrate`. Each test registers users with unique logins, so runs leave rows in the database but never collide.

Conventions and what to cover: `AGENTS.md`, section Tests.
