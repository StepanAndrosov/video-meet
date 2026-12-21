import type { MeetingRecording } from '../../generated/prisma/client.js';
import type {
  StorageService,
  StoredObject,
} from '../../storage/storage.service.js';
import { StubRecordingProcessor } from './stub-recording-processor.js';

const RECORDING = {
  id: 'recording-id',
  storageKey: 'meetings/m/recording-id',
  size: BigInt(1000),
} as MeetingRecording;

describe('StubRecordingProcessor', () => {
  const headObject = vi.fn<(key: string) => Promise<StoredObject | null>>();
  const processor = new StubRecordingProcessor({
    headObject,
  } as unknown as StorageService);

  beforeEach(() => {
    headObject.mockReset();
  });

  it('is ready when the file is there with its size', async () => {
    headObject.mockResolvedValue({ size: 1000, contentType: 'video/mp4' });

    await expect(processor.process(RECORDING)).resolves.toEqual({
      status: 'ready',
    });
    expect(headObject).toHaveBeenCalledWith('meetings/m/recording-id');
  });

  it('fails when the file is missing', async () => {
    headObject.mockResolvedValue(null);

    await expect(processor.process(RECORDING)).resolves.toEqual({
      status: 'failed',
      reason: 'The file is missing from storage',
    });
  });

  it('fails when the file has another size', async () => {
    headObject.mockResolvedValue({ size: 999, contentType: 'video/mp4' });

    await expect(processor.process(RECORDING)).resolves.toEqual({
      status: 'failed',
      reason: 'The file has 999 bytes instead of 1000',
    });
  });

  it('rejects when the storage fails, so that the job is retried', async () => {
    headObject.mockRejectedValue(new Error('storage down'));

    await expect(processor.process(RECORDING)).rejects.toThrow('storage down');
  });
});
