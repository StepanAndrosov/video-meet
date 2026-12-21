import type { MeetingRecording } from '../../generated/prisma/client.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { ProcessingOutcome } from '../processing/recording-processor.js';
import { ProcessRecordingCommand } from './process-recording.command.js';
import { ProcessRecordingHandler } from './process-recording.handler.js';

const ID = 'recording-id';
const RECORDING = { id: ID, status: 'uploaded' } as MeetingRecording;
const TO_PROCESSING = {
  where: { id: ID, status: { in: ['uploaded', 'processing'] } },
  data: { status: 'processing', error: null },
};

describe('ProcessRecordingHandler', () => {
  const findUnique = vi.fn<(args: unknown) => Promise<unknown>>();
  const updateMany = vi.fn<(args: unknown) => Promise<{ count: number }>>();
  const processRecording =
    vi.fn<(recording: MeetingRecording) => Promise<ProcessingOutcome>>();
  const handler = new ProcessRecordingHandler(
    {
      meetingRecording: { findUnique, updateMany },
    } as unknown as PrismaService,
    { process: processRecording },
  );
  const run = (isLastAttempt = false) =>
    handler.execute(new ProcessRecordingCommand(ID, isLastAttempt));

  beforeEach(() => {
    findUnique.mockReset().mockResolvedValue(RECORDING);
    updateMany.mockReset().mockResolvedValue({ count: 1 });
    processRecording.mockReset().mockResolvedValue({ status: 'ready' });
  });

  it('moves the recording to processing, then to ready', async () => {
    await run();

    expect(findUnique).toHaveBeenCalledWith({ where: { id: ID } });
    expect(updateMany).toHaveBeenNthCalledWith(1, TO_PROCESSING);
    expect(processRecording).toHaveBeenCalledWith(RECORDING);
    expect(updateMany).toHaveBeenNthCalledWith(2, {
      where: { id: ID, status: 'processing' },
      data: { status: 'ready', error: null },
    });
  });

  it('stores the reason when processing fails', async () => {
    processRecording.mockResolvedValue({
      status: 'failed',
      reason: 'The file is missing from storage',
    });

    await run();

    expect(updateMany).toHaveBeenLastCalledWith({
      where: { id: ID, status: 'processing' },
      data: { status: 'failed', error: 'The file is missing from storage' },
    });
  });

  it('does nothing for a recording deleted after it was queued', async () => {
    findUnique.mockResolvedValue(null);

    await run();

    expect(updateMany).not.toHaveBeenCalled();
    expect(processRecording).not.toHaveBeenCalled();
  });

  it('does nothing for a recording no longer waiting for processing', async () => {
    updateMany.mockResolvedValue({ count: 0 });

    await run();

    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(processRecording).not.toHaveBeenCalled();
  });

  it('rethrows an error so that the job is retried', async () => {
    processRecording.mockRejectedValue(new Error('storage down'));

    await expect(run(false)).rejects.toThrow('storage down');
    expect(updateMany).toHaveBeenCalledTimes(1);
  });

  it('marks the recording failed when the last attempt throws', async () => {
    processRecording.mockRejectedValue(new Error('storage down'));

    await expect(run(true)).resolves.toBeUndefined();
    expect(updateMany).toHaveBeenLastCalledWith({
      where: { id: ID, status: 'processing' },
      data: {
        status: 'failed',
        error: 'Processing could not finish; try again later',
      },
    });
  });
});
