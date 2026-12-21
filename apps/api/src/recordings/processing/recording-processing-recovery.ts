import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
} from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { RecoverRecordingProcessingCommand } from '../commands/recover-recording-processing.command.js';

/** At start, queues the recordings left `uploaded` or `processing` (FR-7, AC-10). */
@Injectable()
export class RecordingProcessingRecovery implements OnApplicationBootstrap {
  private readonly logger = new Logger(RecordingProcessingRecovery.name);

  constructor(private readonly commandBus: CommandBus) {}

  onApplicationBootstrap(): void {
    // Not awaited: with Redis down, adding jobs waits for it to come back,
    // and the API must start meanwhile.
    void this.recover();
  }

  private async recover(): Promise<void> {
    try {
      const count = await this.commandBus.execute(
        new RecoverRecordingProcessingCommand(),
      );
      if (count > 0) {
        this.logger.log(`Queued ${count} recording(s) left unprocessed`);
      }
    } catch (error) {
      this.logger.error('Could not queue unprocessed recordings', error);
    }
  }
}
