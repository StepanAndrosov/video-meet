import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { getQueueToken } from '@nestjs/bullmq';
import { INestApplication } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { Test, TestingModule } from '@nestjs/testing';
import request, { Response } from 'supertest';
import type { Queue } from 'bullmq';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { CleanUpStaleUploadsCommand } from '../src/recordings/commands/clean-up-stale-uploads.command.js';
import {
  RECORDING_CLEANUP_QUEUE,
  STALE_UPLOAD_CLEANUP_SCHEDULER,
} from '../src/recordings/processing/stale-upload-cleanup.constants.js';
import { StorageService } from '../src/storage/storage.service.js';

// Needs MinIO from docker-compose.yml with the bucket created by minio-init
// (`npm run db:up` in the repo root), besides Postgres.

interface TestUser {
  id: string;
  token: string;
}

interface RecordingBody {
  id: string;
  meetingId: string;
  uploadedById: string;
  fileName: string;
  mimeType: string;
  size: number;
  status: string;
  error: string | null;
  createdAt: string;
  updatedAt: string;
  playbackUrl: string | null;
  downloadUrl: string | null;
  urlsExpireAt: string | null;
}

function recordingOf(res: Response): RecordingBody | null {
  return (res.body as { recording: RecordingBody | null }).recording;
}

function userIdFromToken(token: string): string {
  const [, payload] = token.split('.');
  return (
    JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub: string;
    }
  ).sub;
}

const FILE_NAME = 'Встреча 12.12.mp4';
// After complete the recording is queued for processing, which may already
// have started or finished (recording-processing.e2e-spec.ts covers it)
const COMPLETED_STATUS = expect.stringMatching(
  /^(uploaded|processing|ready)$/,
) as string;
const FILE_CONTENT = Buffer.from('not really a video, but bytes all the same');

describe('Recordings (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let storage: StorageService;

  const server = () => request(app.getHttpServer());
  const auth = (user: TestUser) => ({
    Authorization: `Bearer ${user.token}`,
  });
  const getRecording = (user: TestUser, meetingId: string) =>
    server().get(`/meetings/${meetingId}/recording`).set(auth(user));

  async function registerUser(): Promise<TestUser> {
    const res = await server()
      .post('/auth/register')
      .send({ login: `user-${randomUUID()}`, password: 'S3cret-password!' })
      .expect(201);
    const token = (res.body as { accessToken: string }).accessToken;
    return { id: userIdFromToken(token), token };
  }

  async function createdMeeting(
    owner: TestUser,
    participants: TestUser[] = [],
  ): Promise<string> {
    const res = await server()
      .post('/meetings')
      .set(auth(owner))
      .send({
        title: 'Recorded meeting',
        date: '2027-01-15T10:00:00.000Z',
        participants: participants.map((p) => p.id),
      })
      .expect(201);
    return (res.body as { id: string }).id;
  }

  /**
   * Upload routes come in a later phase: the row is written with Prisma and
   * the file is put into the bucket as a one-part multipart upload.
   */
  async function storedRecording(meetingId: string, owner: TestUser) {
    const id = randomUUID();
    const storageKey = `meetings/${meetingId}/${id}`;
    const { uploadId } = await storage.createMultipartUpload(
      storageKey,
      'video/mp4',
    );
    const [part] = await storage.signUploadParts(
      storageKey,
      uploadId,
      [{ partNumber: 1, size: FILE_CONTENT.length }],
      60,
    );
    const put = await fetch(part.url, { method: 'PUT', body: FILE_CONTENT });
    expect(put.status).toBe(200);
    await storage.completeMultipartUpload(storageKey, uploadId, [
      { partNumber: 1, etag: put.headers.get('etag') ?? '' },
    ]);

    return prisma.meetingRecording.create({
      data: {
        id,
        meetingId,
        uploadedById: owner.id,
        fileName: FILE_NAME,
        mimeType: 'video/mp4',
        size: FILE_CONTENT.length,
        storageKey,
        status: 'ready',
      },
    });
  }

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    storage = app.get(StorageService);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('GET /meetings/:id/recording', () => {
    it('returns the recording and working URLs to the owner', async () => {
      const owner = await registerUser();
      const meetingId = await createdMeeting(owner);
      const stored = await storedRecording(meetingId, owner);

      const res = await getRecording(owner, meetingId).expect(200);

      const recording = recordingOf(res);
      expect(recording).toEqual({
        id: stored.id,
        meetingId,
        uploadedById: owner.id,
        fileName: FILE_NAME,
        mimeType: 'video/mp4',
        size: FILE_CONTENT.length,
        status: 'ready',
        error: null,
        createdAt: stored.createdAt.toISOString(),
        updatedAt: stored.updatedAt.toISOString(),
        playbackUrl: expect.any(String) as string,
        downloadUrl: expect.any(String) as string,
        urlsExpireAt: expect.any(String) as string,
      });

      const download = await fetch(recording!.downloadUrl!);
      expect(download.status).toBe(200);
      expect(Buffer.from(await download.arrayBuffer())).toEqual(FILE_CONTENT);
      expect(download.headers.get('content-disposition')).toBe(
        `attachment; filename="_______ 12.12.mp4"; filename*=UTF-8''${encodeURIComponent(FILE_NAME)}`,
      );

      const playback = await fetch(recording!.playbackUrl!, {
        headers: { Range: 'bytes=0-3' },
      });
      expect(playback.status).toBe(206);
      expect(playback.headers.get('content-type')).toBe('video/mp4');
      expect(playback.headers.get('content-disposition')).toMatch(/^inline;/);
      expect(await playback.text()).toBe('not ');
    });

    it('returns the recording to a participant', async () => {
      const owner = await registerUser();
      const participant = await registerUser();
      const meetingId = await createdMeeting(owner, [participant]);
      const stored = await storedRecording(meetingId, owner);

      const res = await getRecording(participant, meetingId).expect(200);

      const recording = recordingOf(res);
      expect(recording?.id).toBe(stored.id);
      const download = await fetch(recording!.downloadUrl!);
      expect(download.status).toBe(200);
    });

    it('returns null when the meeting has no recording', async () => {
      const owner = await registerUser();
      const meetingId = await createdMeeting(owner);

      const res = await getRecording(owner, meetingId).expect(200);

      expect(res.body).toEqual({ recording: null });
    });

    it('returns 404 to a user who is neither the owner nor a participant', async () => {
      const owner = await registerUser();
      const stranger = await registerUser();
      const meetingId = await createdMeeting(owner);
      await storedRecording(meetingId, owner);

      const notYours = await getRecording(stranger, meetingId).expect(404);
      const missing = await getRecording(stranger, randomUUID()).expect(404);

      expect(notYours.body).toEqual(missing.body);
    });

    it('returns 401 without a token', async () => {
      await server().get(`/meetings/${randomUUID()}/recording`).expect(401);
    });

    it('returns 400 when the id is not a UUID', async () => {
      const user = await registerUser();

      await getRecording(user, 'not-a-uuid').expect(400);
    });
  });

  describe('upload', () => {
    const MiB = 1024 * 1024;

    interface StartBody {
      recording: RecordingBody;
      upload: {
        partSize: number;
        parts: { partNumber: number; url: string }[];
        urlsExpireAt: string;
      };
    }

    const startUpload = (
      user: TestUser,
      meetingId: string,
      body: { fileName: string; mimeType: string; size: number },
    ) =>
      server()
        .post(`/meetings/${meetingId}/recording`)
        .set(auth(user))
        .send(body);

    const completeUpload = (
      user: TestUser,
      meetingId: string,
      parts: { partNumber: number; etag: string }[],
    ) =>
      server()
        .post(`/meetings/${meetingId}/recording/complete`)
        .set(auth(user))
        .send({ parts });

    const deleteRecording = (user: TestUser, meetingId: string) =>
      server().delete(`/meetings/${meetingId}/recording`).set(auth(user));

    /** PUTs each part of `file` to its URL, as the browser does. */
    async function putParts(
      { upload }: StartBody,
      file: Buffer,
    ): Promise<{ partNumber: number; etag: string }[]> {
      return Promise.all(
        upload.parts.map(async ({ partNumber, url }) => {
          const start = (partNumber - 1) * upload.partSize;
          const res = await fetch(url, {
            method: 'PUT',
            body: new Uint8Array(file.subarray(start, start + upload.partSize)),
          });
          expect(res.status).toBe(200);
          return { partNumber, etag: res.headers.get('etag') ?? '' };
        }),
      );
    }

    it('uploads a file in parts straight to the bucket', async () => {
      const owner = await registerUser();
      const meetingId = await createdMeeting(owner);
      // Three parts: 10 MiB, 10 MiB and the rest
      const file = Buffer.alloc(21 * MiB + 123, 7);

      const started = await startUpload(owner, meetingId, {
        fileName: FILE_NAME,
        mimeType: 'video/mp4',
        size: file.length,
      }).expect(201);
      const body = started.body as StartBody;
      expect(body.recording).toMatchObject({
        meetingId,
        uploadedById: owner.id,
        status: 'uploading',
        size: file.length,
      });
      expect(body.upload.partSize).toBe(10 * MiB);
      expect(body.upload.parts.map((p) => p.partNumber)).toEqual([1, 2, 3]);

      const parts = await putParts(body, file);
      const completed = await completeUpload(owner, meetingId, parts).expect(
        200,
      );

      const recording = recordingOf(completed);
      expect(recording).toMatchObject({
        id: body.recording.id,
        meetingId,
        uploadedById: owner.id,
        fileName: FILE_NAME,
        mimeType: 'video/mp4',
        size: file.length,
        status: COMPLETED_STATUS,
      });
      expect(recordingOf(await getRecording(owner, meetingId))).toMatchObject({
        status: COMPLETED_STATUS,
        size: file.length,
      });
      const row = await prisma.meetingRecording.findUniqueOrThrow({
        where: { meetingId },
      });
      expect(row).toMatchObject({
        uploadedById: owner.id,
        fileName: FILE_NAME,
        mimeType: 'video/mp4',
        size: BigInt(file.length),
        storageKey: `meetings/${meetingId}/${body.recording.id}`,
        status: COMPLETED_STATUS,
        uploadId: null,
      });
      const download = await fetch(recording!.downloadUrl!);
      expect(Buffer.from(await download.arrayBuffer()).equals(file)).toBe(true);
    });

    it('returns 400 when a part has a wrong ETag', async () => {
      const owner = await registerUser();
      const meetingId = await createdMeeting(owner);
      const started = await startUpload(owner, meetingId, {
        fileName: 'call.mp3',
        mimeType: 'audio/mpeg',
        size: FILE_CONTENT.length,
      }).expect(201);
      await putParts(started.body as StartBody, FILE_CONTENT);

      await completeUpload(owner, meetingId, [
        { partNumber: 1, etag: '"0123456789abcdef0123456789abcdef"' },
      ]).expect(400);
    });

    it.each([
      ['larger', 10],
      ['smaller', -10],
    ])('refuses a part %s than the declared size', async (_case, extra) => {
      const owner = await registerUser();
      const meetingId = await createdMeeting(owner);
      const started = await startUpload(owner, meetingId, {
        fileName: 'call.mp3',
        mimeType: 'audio/mpeg',
        size: 100,
      }).expect(201);
      const [part] = (started.body as StartBody).upload.parts;

      const put = await fetch(part.url, {
        method: 'PUT',
        body: new Uint8Array(100 + extra),
      });

      expect(put.status).toBe(403);
      const key = `meetings/${meetingId}/${(started.body as StartBody).recording.id}`;
      await deleteRecording(owner, meetingId).expect(204);
      expect(await storage.listMultipartUploads(key)).toEqual([]);
    });

    it('cancels an upload and leaves nothing in the bucket', async () => {
      const owner = await registerUser();
      const meetingId = await createdMeeting(owner);
      const file = Buffer.alloc(11 * MiB, 1);
      const started = await startUpload(owner, meetingId, {
        fileName: FILE_NAME,
        mimeType: 'video/mp4',
        size: file.length,
      }).expect(201);
      const body = started.body as StartBody;
      // Only the first part arrives before the owner cancels
      const [first] = body.upload.parts;
      const put = await fetch(first.url, {
        method: 'PUT',
        body: new Uint8Array(file.subarray(0, body.upload.partSize)),
      });
      expect(put.status).toBe(200);
      // MinIO lists multipart uploads by the whole key, not by a folder
      const key = `meetings/${meetingId}/${body.recording.id}`;
      expect(await storage.listMultipartUploads(key)).toHaveLength(1);

      await deleteRecording(owner, meetingId).expect(204);

      expect(recordingOf(await getRecording(owner, meetingId))).toBeNull();
      expect(await storage.listMultipartUploads(key)).toEqual([]);
      expect(await storage.headObject(key)).toBeNull();
    });

    it('deletes an uploaded recording with its file', async () => {
      const owner = await registerUser();
      const meetingId = await createdMeeting(owner);
      const stored = await storedRecording(meetingId, owner);

      await deleteRecording(owner, meetingId).expect(204);

      expect(recordingOf(await getRecording(owner, meetingId))).toBeNull();
      expect(await storage.headObject(stored.storageKey)).toBeNull();
      // The meeting can get a new recording
      await startUpload(owner, meetingId, {
        fileName: 'call.mp3',
        mimeType: 'audio/mpeg',
        size: 1,
      }).expect(201);
    });

    it('lets only the owner delete', async () => {
      const owner = await registerUser();
      const participant = await registerUser();
      const stranger = await registerUser();
      const meetingId = await createdMeeting(owner, [participant]);
      const stored = await storedRecording(meetingId, owner);

      await deleteRecording(participant, meetingId).expect(403);
      await deleteRecording(stranger, meetingId).expect(404);
      await server().delete(`/meetings/${meetingId}/recording`).expect(401);

      expect(await storage.headObject(stored.storageKey)).not.toBeNull();
    });

    it('returns 404 when there is no recording to delete', async () => {
      const owner = await registerUser();
      const meetingId = await createdMeeting(owner);

      await deleteRecording(owner, meetingId).expect(404);
    });

    it('allows 10 starts an hour per user, then answers 429', async () => {
      const owner = await registerUser();
      const other = await registerUser();
      const meetingId = await createdMeeting(owner);
      const otherMeetingId = await createdMeeting(other);
      const file = { fileName: 'call.mp3', mimeType: 'audio/mpeg', size: 1 };
      // Refused starts are not counted
      for (let i = 0; i < 12; i++) {
        await startUpload(owner, meetingId, {
          ...file,
          fileName: 'call.avi',
        }).expect(400);
      }

      for (let i = 0; i < 10; i++) {
        await startUpload(owner, meetingId, file).expect(201);
        await deleteRecording(owner, meetingId).expect(204);
      }

      await startUpload(owner, meetingId, file).expect(429);
      // The limit is the user's, not the address's
      await startUpload(other, otherMeetingId, file).expect(201);
    });

    it('lets only the owner start an upload', async () => {
      const owner = await registerUser();
      const participant = await registerUser();
      const stranger = await registerUser();
      const meetingId = await createdMeeting(owner, [participant]);
      const file = { fileName: 'call.mp3', mimeType: 'audio/mpeg', size: 1 };

      await startUpload(participant, meetingId, file).expect(403);
      await startUpload(stranger, meetingId, file).expect(404);
      await startUpload(stranger, randomUUID(), file).expect(404);
      await server()
        .post(`/meetings/${meetingId}/recording`)
        .send(file)
        .expect(401);
      expect(recordingOf(await getRecording(owner, meetingId))).toBeNull();
    });

    it('returns 409 when the meeting already has a recording', async () => {
      const owner = await registerUser();
      const meetingId = await createdMeeting(owner);
      const file = { fileName: 'call.mp3', mimeType: 'audio/mpeg', size: 1 };
      await startUpload(owner, meetingId, file).expect(201);

      await startUpload(owner, meetingId, file).expect(409);
    });

    it.each([
      [
        'an .avi file',
        { fileName: 'call.avi', mimeType: 'video/x-msvideo', size: MiB },
        'Format .avi is not supported. Supported: mp4, webm, mov, mp3, m4a, wav, ogg',
      ],
      [
        'a PDF named .mp4',
        { fileName: 'call.mp4', mimeType: 'application/pdf', size: MiB },
        'MIME type application/pdf does not match a .mp4 file',
      ],
      [
        'a file of 2.1 GiB',
        {
          fileName: 'call.mp4',
          mimeType: 'video/mp4',
          size: Math.round(2.1 * 1024 * MiB),
        },
        'The file is larger than the limit of 2147483648 bytes',
      ],
    ])('returns 400 on %s before any upload', async (_case, file, message) => {
      const owner = await registerUser();
      const meetingId = await createdMeeting(owner);

      const res = await startUpload(owner, meetingId, file).expect(400);

      expect((res.body as { message: string }).message).toBe(message);
      expect(recordingOf(await getRecording(owner, meetingId))).toBeNull();
    });

    it.each([
      ['no size', { fileName: 'call.mp4', mimeType: 'video/mp4' }],
      ['a size of 0', { fileName: 'call.mp4', mimeType: 'video/mp4', size: 0 }],
      [
        'a slash in the name',
        { fileName: 'a/b.mp4', mimeType: 'video/mp4', size: 1 },
      ],
    ])('returns 400 on a body with %s', async (_case, body) => {
      const owner = await registerUser();
      const meetingId = await createdMeeting(owner);

      await server()
        .post(`/meetings/${meetingId}/recording`)
        .set(auth(owner))
        .send(body)
        .expect(400);
    });

    it('lets only the owner complete an upload', async () => {
      const owner = await registerUser();
      const participant = await registerUser();
      const stranger = await registerUser();
      const meetingId = await createdMeeting(owner, [participant]);
      const started = await startUpload(owner, meetingId, {
        fileName: 'call.mp3',
        mimeType: 'audio/mpeg',
        size: FILE_CONTENT.length,
      }).expect(201);
      const parts = await putParts(started.body as StartBody, FILE_CONTENT);

      await completeUpload(participant, meetingId, parts).expect(403);
      await completeUpload(stranger, meetingId, parts).expect(404);
      await server()
        .post(`/meetings/${meetingId}/recording/complete`)
        .send({ parts })
        .expect(401);
      await completeUpload(owner, meetingId, []).expect(400);

      await completeUpload(owner, meetingId, parts).expect(200);
    });

    it('returns 404 when completing without a recording', async () => {
      const owner = await registerUser();
      const meetingId = await createdMeeting(owner);

      await completeUpload(owner, meetingId, [
        { partNumber: 1, etag: '"etag"' },
      ]).expect(404);
    });

    it('finishes a complete retried after the storage joined the parts', async () => {
      const owner = await registerUser();
      const meetingId = await createdMeeting(owner);
      const started = await startUpload(owner, meetingId, {
        fileName: 'call.mp3',
        mimeType: 'audio/mpeg',
        size: FILE_CONTENT.length,
      }).expect(201);
      const body = started.body as StartBody;
      const parts = await putParts(body, FILE_CONTENT);
      // The first complete joined the parts, then failed before the database
      const row = await prisma.meetingRecording.findUniqueOrThrow({
        where: { meetingId },
      });
      await storage.completeMultipartUpload(
        row.storageKey,
        row.uploadId!,
        parts,
      );

      const res = await completeUpload(owner, meetingId, parts).expect(200);

      expect(recordingOf(res)).toMatchObject({ status: COMPLETED_STATUS });
    });

    it('returns 409 when completing twice', async () => {
      const owner = await registerUser();
      const meetingId = await createdMeeting(owner);
      const started = await startUpload(owner, meetingId, {
        fileName: 'call.mp3',
        mimeType: 'audio/mpeg',
        size: FILE_CONTENT.length,
      }).expect(201);
      const parts = await putParts(started.body as StartBody, FILE_CONTENT);
      await completeUpload(owner, meetingId, parts).expect(200);

      await completeUpload(owner, meetingId, parts).expect(409);
    });

    describe('cleanup of abandoned uploads', () => {
      /** An upload started through the API with its first part sent. */
      async function abandonedUpload() {
        const owner = await registerUser();
        const meetingId = await createdMeeting(owner);
        const file = Buffer.alloc(11 * MiB, 3);
        const started = await startUpload(owner, meetingId, {
          fileName: FILE_NAME,
          mimeType: 'video/mp4',
          size: file.length,
        }).expect(201);
        const body = started.body as StartBody;
        const [first] = body.upload.parts;
        const put = await fetch(first.url, {
          method: 'PUT',
          body: new Uint8Array(file.subarray(0, body.upload.partSize)),
        });
        expect(put.status).toBe(200);
        const key = `meetings/${meetingId}/${body.recording.id}`;
        expect(await storage.listMultipartUploads(key)).toHaveLength(1);
        return { owner, meetingId, id: body.recording.id, key };
      }

      const hoursAgo = (hours: number) =>
        new Date(Date.now() - hours * 60 * 60 * 1000);

      it('drops an upload left for more than 24 hours with its parts (AC-17)', async () => {
        const { owner, meetingId, id, key } = await abandonedUpload();
        await prisma.meetingRecording.update({
          where: { id },
          data: { createdAt: hoursAgo(25) },
        });

        const dropped = await app
          .get(CommandBus)
          .execute(new CleanUpStaleUploadsCommand());

        expect(dropped).toBeGreaterThanOrEqual(1);
        expect(
          await prisma.meetingRecording.findUnique({ where: { id } }),
        ).toBeNull();
        expect(await storage.listMultipartUploads(key)).toEqual([]);
        expect(recordingOf(await getRecording(owner, meetingId))).toBeNull();
      });

      it('keeps a recent upload and a finished recording', async () => {
        const recent = await abandonedUpload();
        await prisma.meetingRecording.update({
          where: { id: recent.id },
          data: { createdAt: hoursAgo(23) },
        });
        const owner = await registerUser();
        const meetingId = await createdMeeting(owner);
        const old = await storedRecording(meetingId, owner);
        await prisma.meetingRecording.update({
          where: { id: old.id },
          data: { createdAt: hoursAgo(48) },
        });

        await app.get(CommandBus).execute(new CleanUpStaleUploadsCommand());

        expect(
          await prisma.meetingRecording.findUnique({
            where: { id: recent.id },
          }),
        ).toMatchObject({ status: 'uploading' });
        expect(await storage.listMultipartUploads(recent.key)).toHaveLength(1);
        expect(
          await prisma.meetingRecording.findUnique({ where: { id: old.id } }),
        ).not.toBeNull();
        await deleteRecording(recent.owner, recent.meetingId).expect(204);
      });

      it('schedules the cleanup every hour in BullMQ', async () => {
        const queue = app.get<Queue>(getQueueToken(RECORDING_CLEANUP_QUEUE));
        // Upserted at bootstrap without awaiting it
        let scheduler = await queue.getJobScheduler(
          STALE_UPLOAD_CLEANUP_SCHEDULER,
        );
        for (let i = 0; !scheduler && i < 20; i++) {
          await sleep(100);
          scheduler = await queue.getJobScheduler(
            STALE_UPLOAD_CLEANUP_SCHEDULER,
          );
        }

        expect(scheduler).toMatchObject({ every: 60 * 60 * 1000 });
      });
    });
  });

  describe('bucket', () => {
    it('refuses anonymous access to an object', async () => {
      const owner = await registerUser();
      const meetingId = await createdMeeting(owner);
      await storedRecording(meetingId, owner);
      const { downloadUrl } = recordingOf(
        await getRecording(owner, meetingId).expect(200),
      )!;

      const url = new URL(downloadUrl!);
      const anonymous = await fetch(url.origin + url.pathname);

      expect(anonymous.status).toBe(403);
    });

    it('stops serving a presigned URL once it expires', async () => {
      const owner = await registerUser();
      const meetingId = await createdMeeting(owner);
      const stored = await storedRecording(meetingId, owner);
      const url = await storage.signDownload(stored.storageKey, {
        fileName: FILE_NAME,
        contentType: 'video/mp4',
        disposition: 'attachment',
        ttl: 1,
      });

      expect((await fetch(url)).status).toBe(200);
      await sleep(2_000);
      expect((await fetch(url)).status).toBe(403);
    });
  });
});
