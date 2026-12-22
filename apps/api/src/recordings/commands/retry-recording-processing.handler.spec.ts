import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { QueryBus } from '@nestjs/cqrs';
import { GetMeetingQuery } from '../../meetings/queries/get-meeting.query.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { GetRecordingQuery } from '../queries/get-recording.query.js';
import { RetryRecordingProcessingCommand } from './retry-recording-processing.command.js';
import { RetryRecordingProcessingHandler } from './retry-recording-processing.handler.js';

const MEETING = '00000000-0000-4000-8000-0000000000aa';
const OWNER = '00000000-0000-4000-8000-000000000001';
const PARTICIPANT = '00000000-0000-4000-8000-000000000002';
const RESPONSE = { recording: { id: 'recording-id', status: 'uploaded' } };

describe('RetryRecordingProcessingHandler', () => {
  const findUnique = vi.fn<(args: unknown) => Promise<unknown>>();
  const updateMany = vi.fn<(args: unknown) => Promise<{ count: number }>>();
  const execute = vi.fn<(query: unknown) => Promise<unknown>>();
  const enqueue =
    vi.fn<
      (recordingId: string, options?: { retry?: boolean }) => Promise<void>
    >();
  const handler = new RetryRecordingProcessingHandler(
    {
      meetingRecording: { findUnique, updateMany },
    } as unknown as PrismaService,
    { execute } as unknown as QueryBus,
    { enqueue },
  );
  const retry = (userId = OWNER) =>
    handler.execute(new RetryRecordingProcessingCommand(MEETING, userId));

  beforeEach(() => {
    findUnique.mockReset().mockResolvedValue({ id: 'recording-id' });
    updateMany.mockReset().mockResolvedValue({ count: 1 });
    execute
      .mockReset()
      .mockImplementation((query) =>
        Promise.resolve(
          query instanceof GetMeetingQuery
            ? { id: MEETING, ownerId: OWNER }
            : RESPONSE,
        ),
      );
    enqueue.mockReset().mockResolvedValue();
  });

  it('makes a failed recording uploaded again and queues it', async () => {
    await expect(retry()).resolves.toBe(RESPONSE);

    expect(execute).toHaveBeenCalledWith(new GetMeetingQuery(MEETING, OWNER));
    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'recording-id', status: 'failed' },
      data: { status: 'uploaded', error: null },
    });
    expect(enqueue).toHaveBeenCalledWith('recording-id', { retry: true });
    expect(updateMany.mock.invocationCallOrder[0]).toBeLessThan(
      enqueue.mock.invocationCallOrder[0],
    );
    expect(execute).toHaveBeenLastCalledWith(
      new GetRecordingQuery(MEETING, OWNER),
    );
  });

  it('answers even when the queue fails: the recording is queued at the next start', async () => {
    enqueue.mockRejectedValue(new Error('redis down'));

    await expect(retry()).resolves.toBe(RESPONSE);
  });

  it('passes on the 404 of a meeting the user may not see', async () => {
    execute.mockRejectedValue(new NotFoundException('Meeting not found'));

    await expect(retry()).rejects.toBeInstanceOf(NotFoundException);
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('returns 403 to a participant', async () => {
    await expect(retry(PARTICIPANT)).rejects.toBeInstanceOf(ForbiddenException);
    expect(updateMany).not.toHaveBeenCalled();
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('returns 404 when the meeting has no recording', async () => {
    findUnique.mockResolvedValue(null);

    await expect(retry()).rejects.toBeInstanceOf(NotFoundException);
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('returns 409 when the recording is not failed', async () => {
    updateMany.mockResolvedValue({ count: 0 });

    await expect(retry()).rejects.toBeInstanceOf(ConflictException);
    expect(enqueue).not.toHaveBeenCalled();
  });
});
