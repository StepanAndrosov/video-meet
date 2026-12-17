import {
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { QueryBus } from '@nestjs/cqrs';
import type { MeetingRecording } from '../../generated/prisma/client.js';
import { GetMeetingQuery } from '../../meetings/queries/get-meeting.query.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { StorageService } from '../../storage/storage.service.js';
import { DeleteRecordingCommand } from './delete-recording.command.js';
import { DeleteRecordingHandler } from './delete-recording.handler.js';

const MEETING = '00000000-0000-4000-8000-0000000000aa';
const OWNER = '00000000-0000-4000-8000-000000000001';
const PARTICIPANT = '00000000-0000-4000-8000-000000000002';
const KEY = `meetings/${MEETING}/recording-id`;

function recording(
  overrides: Partial<MeetingRecording> = {},
): MeetingRecording {
  return {
    id: 'recording-id',
    meetingId: MEETING,
    uploadedById: OWNER,
    fileName: 'Встреча.mp4',
    mimeType: 'video/mp4',
    size: 1024n,
    storageKey: KEY,
    uploadId: null,
    status: 'ready',
    error: null,
    createdAt: new Date('2027-01-15T09:00:00.000Z'),
    updatedAt: new Date('2027-01-15T09:00:00.000Z'),
    ...overrides,
  };
}

describe('DeleteRecordingHandler', () => {
  const findUnique = vi.fn<(args: unknown) => Promise<unknown>>();
  const deleteMany = vi.fn<(args: unknown) => Promise<{ count: number }>>();
  const execute = vi.fn<(query: unknown) => Promise<unknown>>();
  const abortMultipartUpload =
    vi.fn<(key: string, uploadId: string) => Promise<void>>();
  const deleteObject = vi.fn<(key: string) => Promise<void>>();
  const handler = new DeleteRecordingHandler(
    {
      meetingRecording: { findUnique, deleteMany },
    } as unknown as PrismaService,
    { execute } as unknown as QueryBus,
    { abortMultipartUpload, deleteObject } as unknown as StorageService,
  );
  const remove = (userId = OWNER) =>
    handler.execute(new DeleteRecordingCommand(MEETING, userId));

  beforeEach(() => {
    findUnique.mockReset().mockResolvedValue(recording());
    deleteMany.mockReset().mockResolvedValue({ count: 1 });
    execute.mockReset().mockResolvedValue({ id: MEETING, ownerId: OWNER });
    abortMultipartUpload.mockReset().mockResolvedValue();
    deleteObject.mockReset().mockResolvedValue();
  });

  it('deletes the file and then the recording', async () => {
    await expect(remove()).resolves.toBeUndefined();

    expect(execute).toHaveBeenCalledWith(new GetMeetingQuery(MEETING, OWNER));
    expect(abortMultipartUpload).not.toHaveBeenCalled();
    expect(deleteObject).toHaveBeenCalledWith(KEY);
    expect(deleteMany).toHaveBeenCalledWith({ where: { id: 'recording-id' } });
    expect(deleteObject.mock.invocationCallOrder[0]).toBeLessThan(
      deleteMany.mock.invocationCallOrder[0],
    );
  });

  it('aborts the multipart upload of a recording being uploaded', async () => {
    findUnique.mockResolvedValue(
      recording({ status: 'uploading', uploadId: 'up-1' }),
    );

    await remove();

    expect(abortMultipartUpload).toHaveBeenCalledWith(KEY, 'up-1');
    expect(deleteObject).toHaveBeenCalledWith(KEY);
    expect(deleteMany).toHaveBeenCalledWith({ where: { id: 'recording-id' } });
  });

  it('passes on the 404 of a meeting the user may not see', async () => {
    execute.mockRejectedValue(new NotFoundException('Meeting not found'));

    await expect(remove()).rejects.toBeInstanceOf(NotFoundException);
    expect(deleteObject).not.toHaveBeenCalled();
  });

  it('returns 403 to a participant', async () => {
    await expect(remove(PARTICIPANT)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(deleteObject).not.toHaveBeenCalled();
    expect(deleteMany).not.toHaveBeenCalled();
  });

  it('returns 404 when the meeting has no recording', async () => {
    findUnique.mockResolvedValue(null);

    await expect(remove()).rejects.toBeInstanceOf(NotFoundException);
  });

  it('keeps the recording when the storage fails', async () => {
    deleteObject.mockRejectedValue(
      new ServiceUnavailableException('File storage is unavailable'),
    );

    await expect(remove()).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(deleteMany).not.toHaveBeenCalled();
  });
});
