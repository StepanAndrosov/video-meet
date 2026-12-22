import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { getQueueToken } from '@nestjs/bullmq';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Queue } from 'bullmq';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import type { RecordingStatus } from '../src/generated/prisma/client.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import {
  PROCESS_RECORDING_JOB,
  RECORDING_PROCESSING_QUEUE,
} from '../src/recordings/processing/recording-processing.constants.js';
import { RecordingProcessingQueue } from '../src/recordings/processing/recording-processing-queue.js';
import { StorageService } from '../src/storage/storage.service.js';

// Needs Postgres, MinIO with its bucket and Redis from docker-compose.yml
// (`npm run db:up` in the repo root). The app's own queue worker processes
// the jobs, as in production.

interface TestUser {
  id: string;
  token: string;
}

interface StartBody {
  recording: { id: string };
  upload: { partSize: number; parts: { partNumber: number; url: string }[] };
}

const FINAL: RecordingStatus[] = ['ready', 'failed'];
const CONTENT = Buffer.from('processing e2e: some bytes of a recording');

async function createApp(): Promise<INestApplication<App>> {
  const moduleFixture = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleFixture.createNestApplication<INestApplication<App>>();
  await app.init();
  return app;
}

describe('Recording processing (e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let storage: StorageService;

  const server = () => request(app.getHttpServer());
  const auth = (user: TestUser) => ({
    Authorization: `Bearer ${user.token}`,
  });

  beforeAll(async () => {
    app = await createApp();
    prisma = app.get(PrismaService);
    storage = app.get(StorageService);
  });

  afterAll(async () => {
    await app.close();
  });

  async function registerUser(): Promise<TestUser> {
    const res = await server()
      .post('/auth/register')
      .send({ login: `user-${randomUUID()}`, password: 'S3cret-password!' })
      .expect(201);
    const token = (res.body as { accessToken: string }).accessToken;
    const [, payload] = token.split('.');
    const { sub } = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8'),
    ) as { sub: string };
    return { id: sub, token };
  }

  async function createdMeeting(owner: TestUser): Promise<string> {
    const res = await server()
      .post('/meetings')
      .set(auth(owner))
      .send({
        title: 'Processed meeting',
        date: '2027-01-15T10:00:00.000Z',
        participants: [],
      })
      .expect(201);
    return (res.body as { id: string }).id;
  }

  /** Puts `content` into the bucket as a one-part multipart upload. */
  async function putObject(key: string, content: Buffer): Promise<void> {
    const { uploadId } = await storage.createMultipartUpload(key, 'video/mp4');
    const [part] = await storage.signUploadParts(
      key,
      uploadId,
      [{ partNumber: 1, size: content.length }],
      60,
    );
    const put = await fetch(part.url, {
      method: 'PUT',
      body: new Uint8Array(content),
    });
    expect(put.status).toBe(200);
    await storage.completeMultipartUpload(key, uploadId, [
      { partNumber: 1, etag: put.headers.get('etag') ?? '' },
    ]);
  }

  /** A recording row written with Prisma, without going through the API. */
  async function recordingRow(
    status: RecordingStatus,
    size: number,
    error: string | null = null,
  ) {
    const owner = await registerUser();
    const meetingId = await createdMeeting(owner);
    const id = randomUUID();
    const storageKey = `meetings/${meetingId}/${id}`;
    await prisma.meetingRecording.create({
      data: {
        id,
        meetingId,
        uploadedById: owner.id,
        fileName: 'call.mp4',
        mimeType: 'video/mp4',
        size,
        storageKey,
        status,
        error,
      },
    });
    return { id, storageKey, owner, meetingId };
  }

  /** Polls the row until it reaches `ready` or `failed`. */
  async function settled(id: string, timeoutMs = 30_000) {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const row = await prisma.meetingRecording.findUniqueOrThrow({
        where: { id },
      });
      if (FINAL.includes(row.status) || Date.now() > deadline) {
        return row;
      }
      await sleep(200);
    }
  }

  it('makes an uploaded recording ready within 30 s (AC-8)', async () => {
    const owner = await registerUser();
    const meetingId = await createdMeeting(owner);
    const started = await server()
      .post(`/meetings/${meetingId}/recording`)
      .set(auth(owner))
      .send({
        fileName: 'call.mp4',
        mimeType: 'video/mp4',
        size: CONTENT.length,
      })
      .expect(201);
    const body = started.body as StartBody;
    const [part] = body.upload.parts;
    const put = await fetch(part.url, { method: 'PUT', body: CONTENT });
    expect(put.status).toBe(200);
    const startedAt = Date.now();
    await server()
      .post(`/meetings/${meetingId}/recording/complete`)
      .set(auth(owner))
      .send({ parts: [{ partNumber: 1, etag: put.headers.get('etag') }] })
      .expect(200);

    const row = await settled(body.recording.id);

    expect(row).toMatchObject({ status: 'ready', error: null });
    expect(Date.now() - startedAt).toBeLessThan(30_000);
    const res = await server()
      .get(`/meetings/${meetingId}/recording`)
      .set(auth(owner))
      .expect(200);
    expect(res.body).toMatchObject({
      recording: { status: 'ready', error: null },
    });
  });

  it('fails with a reason when the file is gone from the bucket (AC-9)', async () => {
    const { id } = await recordingRow('uploaded', CONTENT.length);

    await app.get(RecordingProcessingQueue).enqueue(id);

    expect(await settled(id)).toMatchObject({
      status: 'failed',
      error: 'The file is missing from storage',
    });
  });

  it('fails with a reason when the file has another size', async () => {
    const { id, storageKey } = await recordingRow(
      'uploaded',
      CONTENT.length + 1,
    );
    await putObject(storageKey, CONTENT);

    await app.get(RecordingProcessingQueue).enqueue(id);

    expect(await settled(id)).toMatchObject({
      status: 'failed',
      error: `The file has ${CONTENT.length} bytes instead of ${CONTENT.length + 1}`,
    });
  });

  it('finishes a recording left in processing once a new instance starts (AC-10)', async () => {
    // As after a crash mid-processing: the row says processing, no job exists
    const { id, storageKey } = await recordingRow('processing', CONTENT.length);
    await putObject(storageKey, CONTENT);

    const restarted = await createApp();
    try {
      expect(await settled(id)).toMatchObject({ status: 'ready', error: null });
    } finally {
      await restarted.close();
    }
  });

  describe('POST /meetings/:id/recording/retry', () => {
    const retry = (meetingId: string) =>
      server().post(`/meetings/${meetingId}/recording/retry`);

    it('processes a failed recording again (AC-11)', async () => {
      const { id, storageKey, owner, meetingId } = await recordingRow(
        'failed',
        CONTENT.length,
        'Processing could not finish; try again later',
      );
      await putObject(storageKey, CONTENT);

      const res = await retry(meetingId).set(auth(owner)).expect(200);

      const { recording } = res.body as {
        recording: { id: string; status: RecordingStatus; error: unknown };
      };
      expect(recording).toMatchObject({ id, error: null });
      expect(recording.status).not.toBe('failed');
      expect(await settled(id)).toMatchObject({ status: 'ready', error: null });
    });

    it('processes it even while the job that failed it still exists', async () => {
      const { id, storageKey, owner, meetingId } = await recordingRow(
        'failed',
        CONTENT.length,
        'broken',
      );
      await putObject(storageKey, CONTENT);
      // As right after a failure: BullMQ drops the job only once it returns
      const queue = app.get<Queue>(getQueueToken(RECORDING_PROCESSING_QUEUE));
      const leftover = await queue.add(
        PROCESS_RECORDING_JOB,
        { recordingId: id },
        { jobId: id, delay: 60_000 },
      );

      try {
        await retry(meetingId).set(auth(owner)).expect(200);

        expect(await settled(id)).toMatchObject({
          status: 'ready',
          error: null,
        });
      } finally {
        await leftover.remove();
      }
    });

    it('returns 409 when the recording has not failed', async () => {
      const { owner, meetingId } = await recordingRow('ready', CONTENT.length);

      await retry(meetingId).set(auth(owner)).expect(409);
    });

    it('lets only the owner retry', async () => {
      const { id, meetingId } = await recordingRow(
        'failed',
        CONTENT.length,
        'broken',
      );
      const participant = await registerUser();
      await prisma.meetingParticipant.create({
        data: { meetingId, userId: participant.id },
      });
      const stranger = await registerUser();

      await retry(meetingId).set(auth(participant)).expect(403);
      await retry(meetingId).set(auth(stranger)).expect(404);
      expect(
        await prisma.meetingRecording.findUniqueOrThrow({ where: { id } }),
      ).toMatchObject({ status: 'failed', error: 'broken' });
    });

    it('returns 404 when the meeting has no recording', async () => {
      const owner = await registerUser();
      const meetingId = await createdMeeting(owner);

      await retry(meetingId).set(auth(owner)).expect(404);
    });

    it('returns 401 without a token and 400 for an id that is not a UUID', async () => {
      await retry(randomUUID()).expect(401);
      const owner = await registerUser();
      await retry('not-a-uuid').set(auth(owner)).expect(400);
    });
  });
});
