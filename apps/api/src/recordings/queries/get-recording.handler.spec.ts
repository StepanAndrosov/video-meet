import { NotFoundException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { QueryBus } from '@nestjs/cqrs';
import type { Env } from '../../config/env.js';
import type { MeetingRecording } from '../../generated/prisma/client.js';
import { GetMeetingQuery } from '../../meetings/queries/get-meeting.query.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type {
  SignDownloadOptions,
  StorageService,
} from '../../storage/storage.service.js';
import { GetRecordingHandler } from './get-recording.handler.js';
import { GetRecordingQuery } from './get-recording.query.js';

const MEETING = '00000000-0000-4000-8000-0000000000aa';
const USER = '00000000-0000-4000-8000-000000000001';
const NOW = new Date('2027-01-15T10:00:00.000Z');

function recording(
  overrides: Partial<MeetingRecording> = {},
): MeetingRecording {
  return {
    id: 'recording-id',
    meetingId: MEETING,
    uploadedById: USER,
    fileName: 'Встреча.mp4',
    mimeType: 'video/mp4',
    size: 52_428_800n,
    storageKey: `meetings/${MEETING}/recording-id`,
    uploadId: null,
    status: 'ready',
    error: null,
    createdAt: new Date('2027-01-15T09:00:00.000Z'),
    updatedAt: new Date('2027-01-15T09:30:00.000Z'),
    ...overrides,
  };
}

describe('GetRecordingHandler', () => {
  const findUnique =
    vi.fn<(args: { where: { meetingId: string } }) => Promise<unknown>>();
  const execute = vi.fn<(query: unknown) => Promise<unknown>>();
  const signDownload =
    vi.fn<(key: string, options: SignDownloadOptions) => Promise<string>>();
  const get = vi.fn<(key: keyof Env) => unknown>();
  const handler = new GetRecordingHandler(
    { meetingRecording: { findUnique } } as unknown as PrismaService,
    { execute } as unknown as QueryBus,
    { signDownload } as unknown as StorageService,
    { get } as unknown as ConfigService<Env, true>,
  );

  beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
    findUnique.mockReset().mockResolvedValue(recording());
    execute.mockReset().mockResolvedValue({ id: MEETING });
    signDownload
      .mockReset()
      .mockImplementation((_key, { disposition }: SignDownloadOptions) =>
        Promise.resolve(`https://storage/${disposition}`),
      );
    get.mockReset().mockReturnValue(120);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns the recording with playback and download URLs', async () => {
    const result = await handler.execute(new GetRecordingQuery(MEETING, USER));

    expect(execute).toHaveBeenCalledWith(new GetMeetingQuery(MEETING, USER));
    expect(findUnique).toHaveBeenCalledWith({ where: { meetingId: MEETING } });
    expect(result).toEqual({
      recording: {
        id: 'recording-id',
        meetingId: MEETING,
        uploadedById: USER,
        fileName: 'Встреча.mp4',
        mimeType: 'video/mp4',
        size: 52_428_800,
        status: 'ready',
        error: null,
        createdAt: '2027-01-15T09:00:00.000Z',
        updatedAt: '2027-01-15T09:30:00.000Z',
        playbackUrl: 'https://storage/inline',
        downloadUrl: 'https://storage/attachment',
        urlsExpireAt: '2027-01-15T10:02:00.000Z',
      },
    });
  });

  it('signs both URLs with the TTL from the env', async () => {
    await handler.execute(new GetRecordingQuery(MEETING, USER));

    expect(get).toHaveBeenCalledWith('RECORDING_URL_TTL_SECONDS', {
      infer: true,
    });
    const options = {
      fileName: 'Встреча.mp4',
      contentType: 'video/mp4',
      ttl: 120,
    };
    expect(signDownload).toHaveBeenCalledWith(
      `meetings/${MEETING}/recording-id`,
      { ...options, disposition: 'inline' },
    );
    expect(signDownload).toHaveBeenCalledWith(
      `meetings/${MEETING}/recording-id`,
      { ...options, disposition: 'attachment' },
    );
  });

  it('returns null when the meeting has no recording', async () => {
    findUnique.mockResolvedValue(null);

    await expect(
      handler.execute(new GetRecordingQuery(MEETING, USER)),
    ).resolves.toEqual({ recording: null });
    expect(signDownload).not.toHaveBeenCalled();
  });

  it('gives no URLs while the file is being uploaded', async () => {
    findUnique.mockResolvedValue(
      recording({ status: 'uploading', uploadId: 'upload-1' }),
    );

    const { recording: result } = await handler.execute(
      new GetRecordingQuery(MEETING, USER),
    );

    expect(result).toMatchObject({
      status: 'uploading',
      playbackUrl: null,
      downloadUrl: null,
      urlsExpireAt: null,
    });
    expect(signDownload).not.toHaveBeenCalled();
  });

  it('returns the processing error of a failed recording', async () => {
    findUnique.mockResolvedValue(
      recording({ status: 'failed', error: 'The file is missing' }),
    );

    const { recording: result } = await handler.execute(
      new GetRecordingQuery(MEETING, USER),
    );

    expect(result).toMatchObject({
      status: 'failed',
      error: 'The file is missing',
    });
  });

  it('passes on the 404 of a meeting the user may not see', async () => {
    execute.mockRejectedValue(new NotFoundException('Meeting not found'));

    await expect(
      handler.execute(new GetRecordingQuery(MEETING, USER)),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(findUnique).not.toHaveBeenCalled();
  });
});
