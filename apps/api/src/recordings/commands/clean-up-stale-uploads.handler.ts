import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import type { Env } from '../../config/env.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { StorageService } from '../../storage/storage.service.js';
import { CleanUpStaleUploadsCommand } from './clean-up-stale-uploads.command.js';

const HOUR_MS = 60 * 60 * 1000;

@CommandHandler(CleanUpStaleUploadsCommand)
export class CleanUpStaleUploadsHandler implements ICommandHandler<CleanUpStaleUploadsCommand> {
  private readonly logger = new Logger(CleanUpStaleUploadsHandler.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async execute({ now }: CleanUpStaleUploadsCommand): Promise<number> {
    const hours = this.config.get('RECORDING_STALE_UPLOAD_HOURS', {
      infer: true,
    });
    const stale = await this.prisma.meetingRecording.findMany({
      where: {
        status: 'uploading',
        createdAt: { lt: new Date(now.getTime() - hours * HOUR_MS) },
      },
      select: { id: true, storageKey: true, uploadId: true },
      orderBy: { createdAt: 'asc' },
    });

    let dropped = 0;
    for (const recording of stale) {
      // The row goes first and only if still `uploading`: a complete that
      // gets there first keeps its recording, and one that comes later finds
      // no row and deletes the file it has made itself.
      const { count } = await this.prisma.meetingRecording.deleteMany({
        where: { id: recording.id, status: 'uploading' },
      });
      if (count === 0) continue;
      dropped += 1;
      await this.dropFile(recording);
    }
    return dropped;
  }

  /**
   * A storage failure does not stop the other recordings; the parts it leaves
   * are logged with their key and upload id.
   */
  private async dropFile({
    id,
    storageKey,
    uploadId,
  }: {
    id: string;
    storageKey: string;
    uploadId: string | null;
  }): Promise<void> {
    try {
      if (uploadId) {
        await this.storage.abortMultipartUpload(storageKey, uploadId);
      }
      // Also after an abort: a complete may have joined the parts meanwhile
      await this.storage.deleteObject(storageKey);
    } catch (error) {
      this.logger.error(
        `Dropped the stale upload ${id}, but not its parts (key ${storageKey}, upload ${uploadId})`,
        error,
      );
    }
  }
}
