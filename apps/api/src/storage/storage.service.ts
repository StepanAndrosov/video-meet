export interface SignedPart {
  partNumber: number;
  url: string;
}

export interface PartToSign {
  partNumber: number;
  /** Bytes the part must have */
  size: number;
}

export interface UploadedPart {
  partNumber: number;
  etag: string;
}

export interface MultipartUploadInfo {
  key: string;
  uploadId: string;
}

export interface StoredObject {
  /** Bytes */
  size: number;
  contentType: string | undefined;
}

export interface SignDownloadOptions {
  /** Original file name, sent back in Content-Disposition */
  fileName: string;
  contentType: string;
  /** `inline` plays in the browser, `attachment` saves the file */
  disposition: 'inline' | 'attachment';
  /** Seconds the URL stays valid */
  ttl: number;
}

/**
 * The storage refused to complete a multipart upload: a part is missing, too
 * small or has another ETag (`invalid-parts`), or the upload no longer exists
 * (`no-such-upload`). The only storage error that is not a 503.
 */
export class MultipartUploadRejectedError extends Error {
  constructor(readonly reason: 'invalid-parts' | 'no-such-upload') {
    super(`The storage rejected the multipart upload: ${reason}`);
    this.name = 'MultipartUploadRejectedError';
  }
}

/**
 * The file storage of the app: an S3-compatible bucket. Handlers depend on
 * this class only, never on the AWS SDK; it is also the injection token.
 * Every method rejects with `ServiceUnavailableException` (503) when the
 * storage cannot be reached or fails; see `completeMultipartUpload` for the
 * one exception.
 */
export abstract class StorageService {
  /** Presigned GET of an object, for playback or download. */
  abstract signDownload(
    key: string,
    options: SignDownloadOptions,
  ): Promise<string>;

  /** Starts a multipart upload; the browser uploads the parts itself. */
  abstract createMultipartUpload(
    key: string,
    contentType: string,
  ): Promise<{ uploadId: string }>;

  /**
   * Presigned PUT URLs for the given parts of a multipart upload. The
   * signature covers `Content-Length`, so the storage refuses a part whose
   * body has another size.
   */
  abstract signUploadParts(
    key: string,
    uploadId: string,
    parts: PartToSign[],
    ttl: number,
  ): Promise<SignedPart[]>;

  /** Rejects with `MultipartUploadRejectedError` when the parts do not fit. */
  abstract completeMultipartUpload(
    key: string,
    uploadId: string,
    parts: UploadedPart[],
  ): Promise<void>;

  /** Drops the uploaded parts. An upload that no longer exists is not an error. */
  abstract abortMultipartUpload(key: string, uploadId: string): Promise<void>;

  /**
   * Unfinished multipart uploads whose key starts with `prefix`. MinIO matches
   * only a whole key or the empty prefix (all uploads), not a folder such as
   * `meetings/<id>/`.
   */
  abstract listMultipartUploads(prefix: string): Promise<MultipartUploadInfo[]>;

  /** Size and type of an object, or `null` when there is no such object. */
  abstract headObject(key: string): Promise<StoredObject | null>;

  /** Removes an object. A missing object is not an error. */
  abstract deleteObject(key: string): Promise<void>;
}
