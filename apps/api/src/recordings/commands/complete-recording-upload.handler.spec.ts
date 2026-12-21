import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { QueryBus } from '@nestjs/cqrs';
import type { MeetingRecording } from '../../generated/prisma/client.js';
import { GetMeetingQuery } from '../../meetings/queries/get-meeting.query.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import {
  MultipartUploadRejectedError,
  type StorageService,
  type StoredObject,
  type UploadedPart,
} from '../../storage/storage.service.js';
import { GetRecordingQuery } from '../queries/get-recording.query.js';
import { CompleteRecordingUploadCommand } from './complete-recording-upload.command.js';
import { CompleteRecordingUploadHandler } from './complete-recording-upload.handler.js';

const MEETING = '00000000-0000-4000-8000-0000000000aa';
const OWNER = '00000000-0000-4000-8000-000000000001';
const PARTICIPANT = '00000000-0000-4000-8000-000000000002';
const MiB = 1024 * 1024;
const SIZE = 25 * MiB;
const KEY = `meetings/${MEETING}/recording-id`;
const PARTS: UploadedPart[] = [
  { partNumber: 2, etag: '"b"' },
  { partNumber: 1, etag: '"a"' },
  { partNumber: 3, etag: '"c"' },
];
const RESPONSE = { recording: { id: 'recording-id', status: 'uploaded' } };

function recording(
  overrides: Partial<MeetingRecording> = {},
): MeetingRecording {
  return {
    id: 'recording-id',
    meetingId: MEETING,
    uploadedById: OWNER,
    fileName: 'Встреча.mp4',
    mimeType: 'video/mp4',
    size: BigInt(SIZE),
    storageKey: KEY,
    uploadId: 'up-1',
    status: 'uploading',
    error: null,
    createdAt: new Date('2027-01-15T09:00:00.000Z'),
    updatedAt: new Date('2027-01-15T09:00:00.000Z'),
    ...overrides,
  };
}

describe('CompleteRecordingUploadHandler', () => {
  const findUnique = vi.fn<(args: unknown) => Promise<unknown>>();
  const updateMany = vi.fn<(args: unknown) => Promise<{ count: number }>>();
  const deleteMany = vi.fn<(args: unknown) => Promise<{ count: number }>>();
  const execute = vi.fn<(query: unknown) => Promise<unknown>>();
  const completeMultipartUpload =
    vi.fn<
      (key: string, uploadId: string, parts: UploadedPart[]) => Promise<void>
    >();
  const headObject = vi.fn<(key: string) => Promise<StoredObject | null>>();
  const deleteObject = vi.fn<(key: string) => Promise<void>>();
  const enqueue = vi.fn<(recordingId: string) => Promise<void>>();
  const handler = new CompleteRecordingUploadHandler(
    {
      meetingRecording: { findUnique, updateMany, deleteMany },
    } as unknown as PrismaService,
    { execute } as unknown as QueryBus,
    {
      completeMultipartUpload,
      headObject,
      deleteObject,
    } as unknown as StorageService,
    { enqueue },
  );
  const complete = (userId = OWNER, parts = PARTS) =>
    handler.execute(new CompleteRecordingUploadCommand(MEETING, userId, parts));

  beforeEach(() => {
    findUnique.mockReset().mockResolvedValue(recording());
    updateMany.mockReset().mockResolvedValue({ count: 1 });
    deleteMany.mockReset().mockResolvedValue({ count: 1 });
    execute
      .mockReset()
      .mockImplementation((query) =>
        Promise.resolve(
          query instanceof GetMeetingQuery
            ? { id: MEETING, ownerId: OWNER }
            : RESPONSE,
        ),
      );
    completeMultipartUpload.mockReset().mockResolvedValue();
    headObject
      .mockReset()
      .mockResolvedValue({ size: SIZE, contentType: 'video/mp4' });
    deleteObject.mockReset().mockResolvedValue();
    enqueue.mockReset().mockResolvedValue();
  });

  it('completes the upload, marks the recording uploaded and queues it', async () => {
    await expect(complete()).resolves.toEqual(RESPONSE);

    expect(execute).toHaveBeenCalledWith(new GetMeetingQuery(MEETING, OWNER));
    expect(completeMultipartUpload).toHaveBeenCalledWith(KEY, 'up-1', PARTS);
    expect(headObject).toHaveBeenCalledWith(KEY);
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'recording-id', status: 'uploading' },
      data: { status: 'uploaded', uploadId: null },
    });
    expect(enqueue).toHaveBeenCalledWith('recording-id');
    expect(enqueue.mock.invocationCallOrder[0]).toBeGreaterThan(
      updateMany.mock.invocationCallOrder[0],
    );
    expect(execute).toHaveBeenLastCalledWith(
      new GetRecordingQuery(MEETING, OWNER),
    );
    expect(deleteObject).not.toHaveBeenCalled();
  });

  it('still answers when the queue fails: the recording is queued at the next start', async () => {
    enqueue.mockRejectedValue(new Error('Redis is down'));

    await expect(complete()).resolves.toEqual(RESPONSE);
    expect(updateMany).toHaveBeenCalled();
  });

  it('passes on the 404 of a meeting the user may not see', async () => {
    execute.mockRejectedValue(new NotFoundException('Meeting not found'));

    await expect(complete()).rejects.toBeInstanceOf(NotFoundException);
    expect(completeMultipartUpload).not.toHaveBeenCalled();
  });

  it('returns 403 to a participant', async () => {
    await expect(complete(PARTICIPANT)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(completeMultipartUpload).not.toHaveBeenCalled();
  });

  it('returns 404 when the meeting has no recording', async () => {
    findUnique.mockResolvedValue(null);

    await expect(complete()).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns 409 when the recording is already uploaded', async () => {
    findUnique.mockResolvedValue(
      recording({ status: 'uploaded', uploadId: null }),
    );

    await expect(complete()).rejects.toBeInstanceOf(ConflictException);
    expect(completeMultipartUpload).not.toHaveBeenCalled();
  });

  it.each([
    ['a part is missing', PARTS.slice(1)],
    [
      'a part is repeated',
      [PARTS[0], PARTS[1], { partNumber: 1, etag: '"x"' }],
    ],
    ['a part is extra', [...PARTS, { partNumber: 4, etag: '"d"' }]],
  ])('returns 400 when %s', async (_case, parts) => {
    await expect(complete(OWNER, parts)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(completeMultipartUpload).not.toHaveBeenCalled();
  });

  it('returns 400 when the storage rejects the parts', async () => {
    completeMultipartUpload.mockRejectedValue(
      new MultipartUploadRejectedError('invalid-parts'),
    );

    await expect(complete()).rejects.toBeInstanceOf(BadRequestException);
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('returns 409 when the upload and its file are gone from the storage', async () => {
    completeMultipartUpload.mockRejectedValue(
      new MultipartUploadRejectedError('no-such-upload'),
    );
    headObject.mockResolvedValue(null);

    await expect(complete()).rejects.toBeInstanceOf(ConflictException);
    expect(updateMany).not.toHaveBeenCalled();
    expect(deleteObject).not.toHaveBeenCalled();
  });

  it('finishes a retry when the storage already joined the parts', async () => {
    completeMultipartUpload.mockRejectedValue(
      new MultipartUploadRejectedError('no-such-upload'),
    );

    await expect(complete()).resolves.toEqual(RESPONSE);
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'recording-id', status: 'uploading' },
      data: { status: 'uploaded', uploadId: null },
    });
  });

  it('returns 400 and drops the file and the row when the size differs', async () => {
    headObject.mockResolvedValue({ size: SIZE - 1, contentType: 'video/mp4' });

    await expect(complete()).rejects.toThrow(
      new BadRequestException(
        `The uploaded file has ${SIZE - 1} bytes instead of ${SIZE}; upload it again`,
      ),
    );
    expect(deleteObject).toHaveBeenCalledWith(KEY);
    expect(deleteMany).toHaveBeenCalledWith({ where: { id: 'recording-id' } });
    expect(updateMany).not.toHaveBeenCalled();
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('returns 503 when the storage fails', async () => {
    completeMultipartUpload.mockRejectedValue(
      new ServiceUnavailableException('File storage is unavailable'),
    );

    await expect(complete()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('removes the file when the recording was deleted meanwhile', async () => {
    updateMany.mockResolvedValue({ count: 0 });
    findUnique.mockResolvedValueOnce(recording()).mockResolvedValueOnce(null);

    await expect(complete()).rejects.toBeInstanceOf(ConflictException);
    expect(deleteObject).toHaveBeenCalledWith(KEY);
    expect(enqueue).not.toHaveBeenCalled();
  });
});
