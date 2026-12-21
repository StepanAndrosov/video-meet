import type { PrismaService } from '../../prisma/prisma.service.js';
import { RecoverRecordingProcessingHandler } from './recover-recording-processing.handler.js';

describe('RecoverRecordingProcessingHandler', () => {
  const findMany = vi.fn<(args: unknown) => Promise<{ id: string }[]>>();
  const enqueue = vi.fn<(recordingId: string) => Promise<void>>();
  const handler = new RecoverRecordingProcessingHandler(
    { meetingRecording: { findMany } } as unknown as PrismaService,
    { enqueue },
  );

  beforeEach(() => {
    findMany.mockReset().mockResolvedValue([{ id: 'a' }, { id: 'b' }]);
    enqueue.mockReset().mockResolvedValue();
  });

  it('queues the recordings left uploaded or processing', async () => {
    await expect(handler.execute()).resolves.toBe(2);

    expect(findMany).toHaveBeenCalledWith({
      where: { status: { in: ['uploaded', 'processing'] } },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    });
    expect(enqueue.mock.calls).toEqual([['a'], ['b']]);
  });

  it('queues nothing when every recording is settled', async () => {
    findMany.mockResolvedValue([]);

    await expect(handler.execute()).resolves.toBe(0);
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('passes on a queue failure', async () => {
    enqueue.mockRejectedValue(new Error('Redis is down'));

    await expect(handler.execute()).rejects.toThrow('Redis is down');
  });
});
