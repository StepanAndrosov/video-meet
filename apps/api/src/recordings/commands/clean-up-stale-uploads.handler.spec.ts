import type { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { StorageService } from '../../storage/storage.service.js';
import { CleanUpStaleUploadsCommand } from './clean-up-stale-uploads.command.js';
import { CleanUpStaleUploadsHandler } from './clean-up-stale-uploads.handler.js';

const NOW = new Date('2027-01-16T12:00:00.000Z');

describe('CleanUpStaleUploadsHandler', () => {
  const findMany = vi.fn<(args: unknown) => Promise<unknown>>();
  const deleteMany = vi.fn<(args: unknown) => Promise<{ count: number }>>();
  const abortMultipartUpload =
    vi.fn<(key: string, uploadId: string) => Promise<void>>();
  const deleteObject = vi.fn<(key: string) => Promise<void>>();
  const get = vi.fn<(key: string) => unknown>();
  const handler = new CleanUpStaleUploadsHandler(
    { meetingRecording: { findMany, deleteMany } } as unknown as PrismaService,
    { abortMultipartUpload, deleteObject } as unknown as StorageService,
    { get } as unknown as ConfigService<Env, true>,
  );
  const cleanUp = () => handler.execute(new CleanUpStaleUploadsCommand(NOW));

  beforeEach(() => {
    findMany.mockReset().mockResolvedValue([
      { id: 'a', storageKey: 'meetings/m1/a', uploadId: 'up-a' },
      { id: 'b', storageKey: 'meetings/m2/b', uploadId: 'up-b' },
    ]);
    deleteMany.mockReset().mockResolvedValue({ count: 1 });
    abortMultipartUpload.mockReset().mockResolvedValue();
    deleteObject.mockReset().mockResolvedValue();
    get.mockReset().mockReturnValue(24);
  });

  it('selects only uploads still uploading after the threshold', async () => {
    await cleanUp();

    expect(get).toHaveBeenCalledWith('RECORDING_STALE_UPLOAD_HOURS', {
      infer: true,
    });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: 'uploading',
          createdAt: { lt: new Date('2027-01-15T12:00:00.000Z') },
        },
      }),
    );
  });

  it('drops each row, then aborts its upload and deletes its object', async () => {
    await expect(cleanUp()).resolves.toBe(2);

    expect(deleteMany).toHaveBeenCalledWith({
      where: { id: 'a', status: 'uploading' },
    });
    expect(abortMultipartUpload).toHaveBeenCalledWith('meetings/m1/a', 'up-a');
    expect(abortMultipartUpload).toHaveBeenCalledWith('meetings/m2/b', 'up-b');
    expect(deleteObject).toHaveBeenCalledWith('meetings/m1/a');
    expect(deleteMany.mock.invocationCallOrder[0]).toBeLessThan(
      abortMultipartUpload.mock.invocationCallOrder[0],
    );
  });

  it('leaves a recording that left uploading meanwhile', async () => {
    deleteMany.mockResolvedValueOnce({ count: 0 });

    await expect(cleanUp()).resolves.toBe(1);

    expect(abortMultipartUpload).toHaveBeenCalledTimes(1);
    expect(abortMultipartUpload).toHaveBeenCalledWith('meetings/m2/b', 'up-b');
  });

  it('goes on with the others when the storage fails', async () => {
    abortMultipartUpload.mockRejectedValueOnce(new Error('storage down'));

    await expect(cleanUp()).resolves.toBe(2);

    expect(abortMultipartUpload).toHaveBeenCalledTimes(2);
  });

  it('does nothing without stale uploads', async () => {
    findMany.mockResolvedValue([]);

    await expect(cleanUp()).resolves.toBe(0);
    expect(deleteMany).not.toHaveBeenCalled();
  });
});
