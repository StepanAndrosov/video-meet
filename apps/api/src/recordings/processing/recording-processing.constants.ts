/** BullMQ queue of recording processing jobs; a job's id is the recording's id. */
export const RECORDING_PROCESSING_QUEUE = 'recording-processing';

/** The only job name of the queue. */
export const PROCESS_RECORDING_JOB = 'process';

export interface ProcessRecordingJobData {
  recordingId: string;
}
