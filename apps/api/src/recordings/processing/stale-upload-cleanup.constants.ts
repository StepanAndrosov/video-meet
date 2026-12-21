/** BullMQ queue of the periodic cleanup of abandoned uploads (FR-19). */
export const RECORDING_CLEANUP_QUEUE = 'recording-cleanup';

/** Id of the job scheduler: every instance upserts the same one. */
export const STALE_UPLOAD_CLEANUP_SCHEDULER = 'stale-upload-cleanup';

/** The only job name of the queue. */
export const CLEAN_UP_STALE_UPLOADS_JOB = 'clean-up-stale-uploads';

/** How often the cleanup runs. */
export const STALE_UPLOAD_CLEANUP_EVERY_MS = 60 * 60 * 1000;
