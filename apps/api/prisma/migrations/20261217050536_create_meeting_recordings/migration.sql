-- CreateEnum
CREATE TYPE "recording_status" AS ENUM ('uploading', 'uploaded', 'processing', 'ready', 'failed');

-- CreateTable
CREATE TABLE "meeting_recordings" (
    "id" UUID NOT NULL,
    "meeting_id" UUID NOT NULL,
    "uploaded_by_id" UUID NOT NULL,
    "file_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size" BIGINT NOT NULL,
    "storage_key" TEXT NOT NULL,
    "upload_id" TEXT,
    "status" "recording_status" NOT NULL DEFAULT 'uploading',
    "error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "meeting_recordings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "meeting_recordings_meeting_id_key" ON "meeting_recordings"("meeting_id");

-- CreateIndex
CREATE UNIQUE INDEX "meeting_recordings_storage_key_key" ON "meeting_recordings"("storage_key");

-- CreateIndex
CREATE INDEX "meeting_recordings_uploaded_by_id_idx" ON "meeting_recordings"("uploaded_by_id");

-- CreateIndex
CREATE INDEX "meeting_recordings_status_created_at_idx" ON "meeting_recordings"("status", "created_at");

-- AddForeignKey
ALTER TABLE "meeting_recordings" ADD CONSTRAINT "meeting_recordings_meeting_id_fkey" FOREIGN KEY ("meeting_id") REFERENCES "meetings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "meeting_recordings" ADD CONSTRAINT "meeting_recordings_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
