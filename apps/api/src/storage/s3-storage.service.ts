import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListMultipartUploadsCommand,
  S3Client,
  S3ServiceException,
  UploadPartCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { contentDisposition } from './content-disposition.js';
import {
  MultipartUploadRejectedError,
  type MultipartUploadInfo,
  type PartToSign,
  type SignDownloadOptions,
  type SignedPart,
  StorageService,
  type StoredObject,
  type UploadedPart,
} from './storage.service.js';

/** Injection tokens of the S3 client and the bucket name. */
export const S3_CLIENT = Symbol('S3_CLIENT');
export const STORAGE_BUCKET = Symbol('STORAGE_BUCKET');

@Injectable()
export class S3StorageService extends StorageService {
  private readonly logger = new Logger(S3StorageService.name);

  constructor(
    @Inject(S3_CLIENT) private readonly s3: S3Client,
    @Inject(STORAGE_BUCKET) private readonly bucket: string,
  ) {
    super();
  }

  signDownload(
    key: string,
    { fileName, contentType, disposition, ttl }: SignDownloadOptions,
  ): Promise<string> {
    return this.call('sign download', () =>
      getSignedUrl(
        this.s3,
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: key,
          ResponseContentDisposition: contentDisposition(disposition, fileName),
          ResponseContentType: contentType,
        }),
        { expiresIn: ttl },
      ),
    );
  }

  createMultipartUpload(
    key: string,
    contentType: string,
  ): Promise<{ uploadId: string }> {
    return this.call('create multipart upload', async () => {
      const { UploadId } = await this.s3.send(
        new CreateMultipartUploadCommand({
          Bucket: this.bucket,
          Key: key,
          ContentType: contentType,
        }),
      );
      if (!UploadId) {
        throw new Error('The storage returned no UploadId');
      }
      return { uploadId: UploadId };
    });
  }

  signUploadParts(
    key: string,
    uploadId: string,
    parts: PartToSign[],
    ttl: number,
  ): Promise<SignedPart[]> {
    return this.call('sign upload parts', () =>
      Promise.all(
        parts.map(async ({ partNumber, size }) => ({
          partNumber,
          url: await getSignedUrl(
            this.s3,
            new UploadPartCommand({
              Bucket: this.bucket,
              Key: key,
              UploadId: uploadId,
              PartNumber: partNumber,
              // Signed: a body of another size gets 403
              ContentLength: size,
            }),
            { expiresIn: ttl },
          ),
        })),
      ),
    );
  }

  completeMultipartUpload(
    key: string,
    uploadId: string,
    parts: UploadedPart[],
  ): Promise<void> {
    return this.call('complete multipart upload', async () => {
      try {
        await this.s3.send(
          new CompleteMultipartUploadCommand({
            Bucket: this.bucket,
            Key: key,
            UploadId: uploadId,
            MultipartUpload: {
              Parts: [...parts]
                .sort((a, b) => a.partNumber - b.partNumber)
                .map(({ partNumber, etag }) => ({
                  PartNumber: partNumber,
                  ETag: etag,
                })),
            },
          }),
        );
      } catch (error) {
        if (INVALID_PARTS_ERRORS.some((name) => isS3Error(error, name))) {
          throw new MultipartUploadRejectedError('invalid-parts');
        }
        if (isS3Error(error, 'NoSuchUpload')) {
          throw new MultipartUploadRejectedError('no-such-upload');
        }
        throw error;
      }
    });
  }

  abortMultipartUpload(key: string, uploadId: string): Promise<void> {
    return this.call('abort multipart upload', async () => {
      try {
        await this.s3.send(
          new AbortMultipartUploadCommand({
            Bucket: this.bucket,
            Key: key,
            UploadId: uploadId,
          }),
        );
      } catch (error) {
        if (!isS3Error(error, 'NoSuchUpload')) {
          throw error;
        }
      }
    });
  }

  listMultipartUploads(prefix: string): Promise<MultipartUploadInfo[]> {
    return this.call('list multipart uploads', async () => {
      const uploads: MultipartUploadInfo[] = [];
      let keyMarker: string | undefined;
      let uploadIdMarker: string | undefined;
      do {
        const page = await this.s3.send(
          new ListMultipartUploadsCommand({
            Bucket: this.bucket,
            Prefix: prefix,
            KeyMarker: keyMarker,
            UploadIdMarker: uploadIdMarker,
          }),
        );
        for (const { Key, UploadId } of page.Uploads ?? []) {
          if (Key && UploadId) {
            uploads.push({ key: Key, uploadId: UploadId });
          }
        }
        keyMarker = page.IsTruncated ? page.NextKeyMarker : undefined;
        uploadIdMarker = page.IsTruncated ? page.NextUploadIdMarker : undefined;
      } while (keyMarker);
      return uploads;
    });
  }

  headObject(key: string): Promise<StoredObject | null> {
    return this.call('head object', async () => {
      try {
        const head = await this.s3.send(
          new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
        );
        return { size: head.ContentLength ?? 0, contentType: head.ContentType };
      } catch (error) {
        // HEAD has no body, so a missing object comes as NotFound
        if (isS3Error(error, 'NotFound') || isS3Error(error, 'NoSuchKey')) {
          return null;
        }
        throw error;
      }
    });
  }

  deleteObject(key: string): Promise<void> {
    return this.call('delete object', async () => {
      // S3 answers 204 for a key that does not exist
      await this.s3.send(
        new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
      );
    });
  }

  /** Runs a storage operation; any failure becomes a 503. */
  private async call<T>(operation: string, run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (error) {
      if (error instanceof MultipartUploadRejectedError) {
        throw error;
      }
      this.logger.error(
        `Storage operation "${operation}" failed`,
        error instanceof Error ? error.stack : String(error),
      );
      throw new ServiceUnavailableException('File storage is unavailable');
    }
  }
}

/** What S3 answers when the parts sent to complete do not fit the upload. */
const INVALID_PARTS_ERRORS = [
  'InvalidPart',
  'InvalidPartOrder',
  'EntityTooSmall',
];

function isS3Error(error: unknown, name: string): boolean {
  return error instanceof S3ServiceException && error.name === name;
}
