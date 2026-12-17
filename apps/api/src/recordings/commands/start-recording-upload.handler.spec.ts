import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { QueryBus } from '@nestjs/cqrs';
import { ThrottlerException, type ThrottlerStorage } from '@nestjs/throttler';
import type { Env } from '../../config/env.js';
import {
  type MeetingRecording,
  Prisma,
} from '../../generated/prisma/client.js';
import { GetMeetingQuery } from '../../meetings/queries/get-meeting.query.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type {
  PartToSign,
  SignedPart,
  StorageService,
} from '../../storage/storage.service.js';
import { StartRecordingUploadCommand } from './start-recording-upload.command.js';
import {
  StartRecordingUploadHandler,
  UPLOAD_START_LIMIT,
  UPLOAD_START_WINDOW_MS,
  UPLOAD_URL_TTL_SECONDS,
} from './start-recording-upload.handler.js';

const MEETING = '00000000-0000-4000-8000-0000000000aa';
const OWNER = '00000000-0000-4000-8000-000000000001';
const PARTICIPANT = '00000000-0000-4000-8000-000000000002';
const NOW = new Date('2027-01-15T10:00:00.000Z');
const MiB = 1024 * 1024;
const LIMIT = 2 * 1024 * MiB;

type CreateData = Omit<
  MeetingRecording,
  'size' | 'error' | 'createdAt' | 'updatedAt'
> & {
  size: number;
};

function command(
  overrides: Partial<{
    userId: string;
    fileName: string;
    mimeType: string;
    size: number;
  }> = {},
) {
  const { userId, fileName, mimeType, size } = {
    userId: OWNER,
    fileName: 'Встреча.mp4',
    mimeType: 'video/mp4',
    size: 25 * MiB,
    ...overrides,
  };
  return new StartRecordingUploadCommand(
    MEETING,
    userId,
    fileName,
    mimeType,
    size,
  );
}

function uniqueViolation() {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint', {
    code: 'P2002',
    clientVersion: 'test',
  });
}

describe('StartRecordingUploadHandler', () => {
  const findUnique = vi.fn<(args: unknown) => Promise<unknown>>();
  const create =
    vi.fn<(args: { data: CreateData }) => Promise<MeetingRecording>>();
  const execute = vi.fn<(query: unknown) => Promise<unknown>>();
  const createMultipartUpload =
    vi.fn<
      (key: string, contentType: string) => Promise<{ uploadId: string }>
    >();
  const signUploadParts =
    vi.fn<
      (
        key: string,
        uploadId: string,
        parts: PartToSign[],
        ttl: number,
      ) => Promise<SignedPart[]>
    >();
  const abortMultipartUpload =
    vi.fn<(key: string, uploadId: string) => Promise<void>>();
  const get = vi.fn<(key: keyof Env) => unknown>();
  const increment = vi.fn<ThrottlerStorage['increment']>();
  const handler = new StartRecordingUploadHandler(
    { meetingRecording: { findUnique, create } } as unknown as PrismaService,
    { execute } as unknown as QueryBus,
    {
      createMultipartUpload,
      signUploadParts,
      abortMultipartUpload,
    } as unknown as StorageService,
    { get } as unknown as ConfigService<Env, true>,
    { increment },
  );
  const blocked = (isBlocked: boolean) => ({
    totalHits: 1,
    timeToExpire: 3600,
    isBlocked,
    timeToBlockExpire: 0,
  });

  beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
    findUnique.mockReset().mockResolvedValue(null);
    create.mockReset().mockImplementation(({ data }) =>
      Promise.resolve({
        ...data,
        size: BigInt(data.size),
        error: null,
        createdAt: NOW,
        updatedAt: NOW,
      }),
    );
    execute.mockReset().mockResolvedValue({ id: MEETING, ownerId: OWNER });
    createMultipartUpload.mockReset().mockResolvedValue({ uploadId: 'up-1' });
    signUploadParts.mockReset().mockImplementation((_key, _uploadId, parts) =>
      Promise.resolve(
        parts.map(({ partNumber }) => ({
          partNumber,
          url: `https://storage/part-${partNumber}`,
        })),
      ),
    );
    abortMultipartUpload.mockReset().mockResolvedValue();
    get.mockReset().mockReturnValue(LIMIT);
    increment.mockReset().mockResolvedValue(blocked(false));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('creates the recording, the multipart upload and the part URLs', async () => {
    const result = await handler.execute(command());

    expect(execute).toHaveBeenCalledWith(new GetMeetingQuery(MEETING, OWNER));
    const { data } = create.mock.calls[0][0];
    expect(data).toEqual({
      id: expect.any(String) as string,
      meetingId: MEETING,
      uploadedById: OWNER,
      fileName: 'Встреча.mp4',
      mimeType: 'video/mp4',
      size: 25 * MiB,
      storageKey: `meetings/${MEETING}/${data.id}`,
      uploadId: 'up-1',
      status: 'uploading',
    });
    expect(createMultipartUpload).toHaveBeenCalledWith(
      data.storageKey,
      'video/mp4',
    );
    expect(signUploadParts).toHaveBeenCalledWith(
      data.storageKey,
      'up-1',
      [
        { partNumber: 1, size: 10 * MiB },
        { partNumber: 2, size: 10 * MiB },
        { partNumber: 3, size: 5 * MiB },
      ],
      UPLOAD_URL_TTL_SECONDS,
    );
    expect(result).toEqual({
      recording: expect.objectContaining({
        id: data.id,
        status: 'uploading',
        size: 25 * MiB,
        playbackUrl: null,
      }) as unknown,
      upload: {
        partSize: 10 * MiB,
        parts: [1, 2, 3].map((partNumber) => ({
          partNumber,
          url: `https://storage/part-${partNumber}`,
        })),
        urlsExpireAt: '2027-01-15T16:00:00.000Z',
      },
    });
  });

  it('keeps the file name out of the object key', async () => {
    await handler.execute(command({ fileName: '../../etc/passwd.mp4' }));

    expect(create.mock.calls[0][0].data.storageKey).toMatch(
      new RegExp(`^meetings/${MEETING}/[0-9a-f-]{36}$`),
    );
  });

  it('stores the MIME type without parameters', async () => {
    await handler.execute(
      command({ fileName: 'call.webm', mimeType: 'audio/webm;codecs=opus' }),
    );

    expect(create.mock.calls[0][0].data.mimeType).toBe('audio/webm');
  });

  it('passes on the 404 of a meeting the user may not see', async () => {
    execute.mockRejectedValue(new NotFoundException('Meeting not found'));

    await expect(handler.execute(command())).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(createMultipartUpload).not.toHaveBeenCalled();
  });

  it('returns 403 to a participant', async () => {
    await expect(
      handler.execute(command({ userId: PARTICIPANT })),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(createMultipartUpload).not.toHaveBeenCalled();
  });

  it('returns 400 on an unsupported type', async () => {
    await expect(
      handler.execute(
        command({ fileName: 'call.avi', mimeType: 'video/x-msvideo' }),
      ),
    ).rejects.toThrow(
      new BadRequestException(
        'Format .avi is not supported. Supported: mp4, webm, mov, mp3, m4a, wav, ogg',
      ),
    );
    expect(createMultipartUpload).not.toHaveBeenCalled();
  });

  it('returns 400 on a file over the limit from the env', async () => {
    await expect(
      handler.execute(command({ size: LIMIT + 1 })),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(get).toHaveBeenCalledWith('RECORDING_MAX_SIZE_BYTES', {
      infer: true,
    });
    expect(createMultipartUpload).not.toHaveBeenCalled();
  });

  it('accepts a file of exactly the limit', async () => {
    await expect(
      handler.execute(command({ size: LIMIT })),
    ).resolves.toBeTruthy();
  });

  it('counts the start per user in a sliding hour', async () => {
    await handler.execute(command());

    expect(increment).toHaveBeenCalledWith(
      `recording-upload-start:${OWNER}`,
      UPLOAD_START_WINDOW_MS,
      UPLOAD_START_LIMIT,
      0,
      'recording-upload-start',
    );
  });

  it('returns 429 over the limit of starts, before any upload', async () => {
    increment.mockResolvedValue(blocked(true));

    await expect(handler.execute(command())).rejects.toBeInstanceOf(
      ThrottlerException,
    );
    expect(createMultipartUpload).not.toHaveBeenCalled();
  });

  it.each([
    ['403', { userId: PARTICIPANT }],
    ['400 on the type', { fileName: 'call.avi', mimeType: 'video/x-msvideo' }],
    ['400 on the size', { size: LIMIT + 1 }],
  ])('does not count a start refused with %s', async (_case, overrides) => {
    await expect(handler.execute(command(overrides))).rejects.toThrow();
    expect(increment).not.toHaveBeenCalled();
  });

  it('returns 409 when the meeting already has a recording', async () => {
    findUnique.mockResolvedValue({ id: 'recording-id' });

    await expect(handler.execute(command())).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(createMultipartUpload).not.toHaveBeenCalled();
    expect(increment).not.toHaveBeenCalled();
  });

  it('returns 409 and aborts the upload when another one won the race', async () => {
    create.mockRejectedValue(uniqueViolation());

    await expect(handler.execute(command())).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(abortMultipartUpload).toHaveBeenCalledWith(
      expect.stringMatching(/^meetings\//),
      'up-1',
    );
  });

  it('keeps the 409 of a lost race when the abort fails too', async () => {
    create.mockRejectedValue(uniqueViolation());
    abortMultipartUpload.mockRejectedValue(
      new ServiceUnavailableException('File storage is unavailable'),
    );
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    await expect(handler.execute(command())).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(abortMultipartUpload).toHaveBeenCalled();
  });

  it('returns 503 when the storage fails, without a recording', async () => {
    createMultipartUpload.mockRejectedValue(
      new ServiceUnavailableException('File storage is unavailable'),
    );

    await expect(handler.execute(command())).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(create).not.toHaveBeenCalled();
  });

  it('aborts the upload when signing the parts fails', async () => {
    signUploadParts.mockRejectedValue(
      new ServiceUnavailableException('File storage is unavailable'),
    );

    await expect(handler.execute(command())).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(create).not.toHaveBeenCalled();
    expect(abortMultipartUpload).toHaveBeenCalled();
  });
});
