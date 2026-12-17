import { S3Client } from '@aws-sdk/client-s3';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import {
  S3_CLIENT,
  S3StorageService,
  STORAGE_BUCKET,
} from './s3-storage.service.js';
import { StorageService } from './storage.service.js';

@Module({
  providers: [
    {
      provide: S3_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) =>
        new S3Client({
          endpoint: config.get('STORAGE_ENDPOINT', { infer: true }),
          region: config.get('STORAGE_REGION', { infer: true }),
          credentials: {
            accessKeyId: config.get('STORAGE_ACCESS_KEY', { infer: true }),
            secretAccessKey: config.get('STORAGE_SECRET_KEY', { infer: true }),
          },
          // MinIO serves buckets as http://host/<bucket>/<key>
          forcePathStyle: true,
          // Otherwise the SDK signs CRC32 checksums into presigned part URLs,
          // which the browser does not send and the storage then rejects.
          requestChecksumCalculation: 'WHEN_REQUIRED',
          responseChecksumValidation: 'WHEN_REQUIRED',
          // Fail fast, so that a request gets a 503 instead of hanging
          maxAttempts: 2,
        }),
    },
    {
      provide: STORAGE_BUCKET,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): string =>
        config.get('STORAGE_BUCKET', { infer: true }),
    },
    { provide: StorageService, useClass: S3StorageService },
  ],
  // Handlers inject the abstract StorageService, never the S3 client
  exports: [StorageService],
})
export class StorageModule {}
