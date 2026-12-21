import { Command } from '@nestjs/cqrs';

/**
 * Queues every recording left `uploaded` or `processing`, for instance by a
 * restart (FR-7, AC-10). Idempotent: a recording whose job is still waiting
 * or running is not queued twice. Resolves to the number of recordings found.
 */
export class RecoverRecordingProcessingCommand extends Command<number> {}
