import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { CommandHandler, type ICommandHandler, QueryBus } from '@nestjs/cqrs';
import { GetMeetingQuery } from '../../meetings/queries/get-meeting.query.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { StorageService } from '../../storage/storage.service.js';
import { DeleteRecordingCommand } from './delete-recording.command.js';

@CommandHandler(DeleteRecordingCommand)
export class DeleteRecordingHandler implements ICommandHandler<DeleteRecordingCommand> {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queryBus: QueryBus,
    private readonly storage: StorageService,
  ) {}

  async execute({ meetingId, userId }: DeleteRecordingCommand): Promise<void> {
    // 404 for anyone who may not see the meeting
    const meeting = await this.queryBus.execute(
      new GetMeetingQuery(meetingId, userId),
    );
    if (meeting.ownerId !== userId) {
      throw new ForbiddenException(
        'Only the owner of the meeting can delete its recording',
      );
    }

    const recording = await this.prisma.meetingRecording.findUnique({
      where: { meetingId },
    });
    if (!recording) {
      throw new NotFoundException('The meeting has no recording');
    }

    // The file goes first: when the storage fails (503) the row stays, so
    // the owner can try again and no row points to a missing file.
    if (recording.uploadId) {
      // Drops the uploaded parts of an unfinished upload
      await this.storage.abortMultipartUpload(
        recording.storageKey,
        recording.uploadId,
      );
    }
    // Also after an abort: a complete may have finished in the meantime
    await this.storage.deleteObject(recording.storageKey);

    await this.prisma.meetingRecording.deleteMany({
      where: { id: recording.id },
    });
  }
}
