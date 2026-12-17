import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request, { Response } from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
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
    const [part] = await storage.signUploadParts(storageKey, uploadId, [1], 60);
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
