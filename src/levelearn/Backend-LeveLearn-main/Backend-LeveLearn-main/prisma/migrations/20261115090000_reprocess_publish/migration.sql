-- CreateEnum
CREATE TYPE "JobScope" AS ENUM ('ALL', 'SEGMENT');

-- DropIndex
DROP INDEX "question_slots_segmentId_slotIndex_key";

-- DropIndex
DROP INDEX "transcript_chunks_videoSourceId_version_code_key";

-- DropIndex
DROP INDEX "video_segments_videoSourceId_index_key";

-- AlterTable
ALTER TABLE "processing_jobs" ADD COLUMN     "generation" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "previousVideoStatus" "VideoStatus",
ADD COLUMN     "scope" "JobScope" NOT NULL DEFAULT 'ALL',
ADD COLUMN     "segmentId" INTEGER;

-- AlterTable
ALTER TABLE "publication_versions" ADD COLUMN     "chapterId" INTEGER;

-- AlterTable
ALTER TABLE "question_slots" ADD COLUMN     "attemptNo" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "jobId" INTEGER,
ADD COLUMN     "superseded" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "supersededByJobId" INTEGER;

-- AlterTable
ALTER TABLE "transcript_chunks" ADD COLUMN     "generation" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "video_segments" ADD COLUMN     "generation" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "video_sources" ADD COLUMN     "currentGeneration" INTEGER NOT NULL DEFAULT 1;

-- CreateIndex
CREATE INDEX "processing_jobs_segmentId_idx" ON "processing_jobs"("segmentId");

-- CreateIndex
CREATE INDEX "publication_versions_chapterId_idx" ON "publication_versions"("chapterId");

-- CreateIndex
CREATE INDEX "question_slots_jobId_idx" ON "question_slots"("jobId");

-- CreateIndex
CREATE INDEX "question_slots_supersededByJobId_idx" ON "question_slots"("supersededByJobId");

-- CreateIndex
CREATE UNIQUE INDEX "question_slots_segmentId_slotIndex_attemptNo_key" ON "question_slots"("segmentId", "slotIndex", "attemptNo");

-- CreateIndex
CREATE UNIQUE INDEX "transcript_chunks_videoSourceId_generation_version_code_key" ON "transcript_chunks"("videoSourceId", "generation", "version", "code");

-- CreateIndex
CREATE UNIQUE INDEX "video_segments_videoSourceId_generation_index_key" ON "video_segments"("videoSourceId", "generation", "index");

-- AddForeignKey
ALTER TABLE "processing_jobs" ADD CONSTRAINT "processing_jobs_segmentId_fkey" FOREIGN KEY ("segmentId") REFERENCES "video_segments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_slots" ADD CONSTRAINT "question_slots_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "processing_jobs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "publication_versions" ADD CONSTRAINT "publication_versions_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "chapters"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Backfill: slot lama ditautkan ke job pembuatnya lewat ModelRun QG
UPDATE "question_slots" AS qs SET "jobId" = mr."jobId" FROM "model_runs" AS mr WHERE qs."modelRunId" = mr."id" AND qs."jobId" IS NULL;
