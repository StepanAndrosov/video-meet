import {
  NoSuchUpload,
  NotFound,
  S3Client,
  type S3ClientConfig,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { Logger, ServiceUnavailableException } from '@nestjs/common';
import { S3StorageService } from './s3-storage.service.js';
import { MultipartUploadRejectedError } from './storage.service.js';

const KEY = 'meetings/m-1/r-1';

const config: S3ClientConfig = {
  endpoint: 'http://localhost:9000',
  region: 'us-east-1',
  credentials: { accessKeyId: 'key', secretAccessKey: 'secret' },
  forcePathStyle: true,
  requestChecksumCalculation: 'WHEN_REQUIRED',
  responseChecksumValidation: 'WHEN_REQUIRED',
};

describe('S3StorageService', () => {
  // Presigning is local: a real client is used, no request is sent.
  const storage = new S3StorageService(new S3Client(config), 'recordings');

  describe('signDownload', () => {
    it('signs a GET of the object that expires after the given TTL', async () => {
      const url = new URL(
        await storage.signDownload(KEY, {
          fileName: 'Встреча.mp4',
          contentType: 'video/mp4',
          disposition: 'attachment',
          ttl: 60,
        }),
      );

      expect(url.origin + url.pathname).toBe(
        `http://localhost:9000/recordings/${KEY}`,
      );
      expect(url.searchParams.get('X-Amz-Expires')).toBe('60');
      expect(url.searchParams.get('response-content-type')).toBe('video/mp4');
      expect(url.searchParams.get('response-content-disposition')).toBe(
        `attachment; filename="_______.mp4"; filename*=UTF-8''%D0%92%D1%81%D1%82%D1%80%D0%B5%D1%87%D0%B0.mp4`,
      );
    });

    it('signs an inline URL for playback', async () => {
      const url = new URL(
        await storage.signDownload(KEY, {
          fileName: 'a.mp4',
          contentType: 'video/mp4',
          disposition: 'inline',
          ttl: 900,
        }),
      );

      expect(url.searchParams.get('response-content-disposition')).toMatch(
        /^inline;/,
      );
      expect(url.searchParams.get('X-Amz-Expires')).toBe('900');
    });
  });

  describe('signUploadParts', () => {
    it('signs a PUT per part with its size, without checksum parameters', async () => {
      const parts = await storage.signUploadParts(
        KEY,
        'upload-1',
        [
          { partNumber: 1, size: 10 },
          { partNumber: 2, size: 3 },
        ],
        300,
      );

      expect(parts.map((p) => p.partNumber)).toEqual([1, 2]);
      for (const { partNumber, url } of parts) {
        const { searchParams } = new URL(url);
        expect(searchParams.get('partNumber')).toBe(String(partNumber));
        expect(searchParams.get('uploadId')).toBe('upload-1');
        expect(searchParams.get('X-Amz-Expires')).toBe('300');
        expect(searchParams.get('X-Amz-SignedHeaders')).toBe(
          'content-length;host',
        );
        expect(url).not.toMatch(/x-amz-checksum|x-amz-sdk-checksum/i);
      }
    });
  });

  describe('when the storage answers', () => {
    const send = vi.fn<(command: unknown) => Promise<unknown>>();
    const stubbed = new S3StorageService(
      { send } as unknown as S3Client,
      'recordings',
    );

    beforeEach(() => {
      send.mockReset();
    });

    it('returns the upload id of a new multipart upload', async () => {
      send.mockResolvedValue({ UploadId: 'upload-1' });

      await expect(
        stubbed.createMultipartUpload(KEY, 'video/mp4'),
      ).resolves.toEqual({ uploadId: 'upload-1' });
    });

    it('returns null for a missing object', async () => {
      send.mockRejectedValue(
        new NotFound({ message: 'NotFound', $metadata: {} }),
      );

      await expect(stubbed.headObject(KEY)).resolves.toBeNull();
    });

    it('treats aborting an upload that is gone as done', async () => {
      send.mockRejectedValue(
        new NoSuchUpload({ message: 'NoSuchUpload', $metadata: {} }),
      );

      await expect(
        stubbed.abortMultipartUpload(KEY, 'upload-1'),
      ).resolves.toBeUndefined();
    });

    it.each([
      ['InvalidPart', 'invalid-parts'],
      ['InvalidPartOrder', 'invalid-parts'],
      ['EntityTooSmall', 'invalid-parts'],
      ['NoSuchUpload', 'no-such-upload'],
    ])(
      'rejects completing with %s as %s, not as a 503',
      async (name, reason) => {
        send.mockRejectedValue(
          new S3ServiceException({
            name,
            message: name,
            $fault: 'client',
            $metadata: {},
          }),
        );

        const completing = stubbed.completeMultipartUpload(KEY, 'u-1', [
          { partNumber: 1, etag: '"etag"' },
        ]);

        await expect(completing).rejects.toBeInstanceOf(
          MultipartUploadRejectedError,
        );
        await expect(completing).rejects.toMatchObject({ reason });
      },
    );

    it('lists unfinished uploads across pages', async () => {
      send
        .mockResolvedValueOnce({
          Uploads: [{ Key: KEY, UploadId: 'u-1' }],
          IsTruncated: true,
          NextKeyMarker: KEY,
          NextUploadIdMarker: 'u-1',
        })
        .mockResolvedValueOnce({
          Uploads: [{ Key: KEY, UploadId: 'u-2' }],
          IsTruncated: false,
        });

      await expect(
        stubbed.listMultipartUploads('meetings/m-1/'),
      ).resolves.toEqual([
        { key: KEY, uploadId: 'u-1' },
        { key: KEY, uploadId: 'u-2' },
      ]);
      expect(send).toHaveBeenCalledTimes(2);
    });

    it.each([
      [
        'createMultipartUpload',
        () => stubbed.createMultipartUpload(KEY, 'video/mp4'),
      ],
      [
        'completeMultipartUpload',
        () =>
          stubbed.completeMultipartUpload(KEY, 'u-1', [
            { partNumber: 1, etag: '"e"' },
          ]),
      ],
      ['abortMultipartUpload', () => stubbed.abortMultipartUpload(KEY, 'u-1')],
      ['headObject', () => stubbed.headObject(KEY)],
      ['deleteObject', () => stubbed.deleteObject(KEY)],
      ['listMultipartUploads', () => stubbed.listMultipartUploads('meetings/')],
    ])('%s rejects with 503 when the storage is down', async (_name, run) => {
      vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      send.mockRejectedValue(
        Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:9000'), {
          code: 'ECONNREFUSED',
        }),
      );

      await expect(run()).rejects.toBeInstanceOf(ServiceUnavailableException);
    });
  });
});
