import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { PrismaService } from '../../prisma/prisma.service.js';
import { RecordingProcessingQueue } from '../processing/recording-processing-queue.js';
import { RecoverRecordingProcessingCommand } from './recover-recording-processing.command.js';

@CommandHandler(RecoverRecordingProcessingCommand)
export class RecoverRecordingProcessingHandler implements ICommandHandler<RecoverRecordingProcessingCommand> {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: RecordingProcessingQueue,
  ) {}

  async execute(): Promise<number> {
    const recordings = await this.prisma.meetingRecording.findMany({
      where: { status: { in: ['uploaded', 'processing'] } },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    });
    for (const { id } of recordings) {
      await this.queue.enqueue(id);
    }
    return recordings.length;
  }
}
