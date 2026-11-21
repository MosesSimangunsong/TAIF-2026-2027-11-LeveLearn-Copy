-- AlterTable
ALTER TABLE "processing_jobs" ADD COLUMN     "stageTimings" JSONB NOT NULL DEFAULT '[]';

-- AlterTable
ALTER TABLE "review_records" ADD COLUMN     "reviewDurationSec" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "practice_attempts" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER NOT NULL,
    "videoSourceId" INTEGER NOT NULL,
    "publicationVersionId" INTEGER NOT NULL,
    "score" INTEGER NOT NULL,
    "correct" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "practice_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "practice_answers" (
    "id" SERIAL NOT NULL,
    "attemptId" INTEGER NOT NULL,
    "slotId" INTEGER NOT NULL,
    "questionVersionId" INTEGER NOT NULL,
    "explanationVersionId" INTEGER NOT NULL,
    "choice" VARCHAR(1),
    "correct" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "practice_answers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "practice_attempts_userId_videoSourceId_idx" ON "practice_attempts"("userId", "videoSourceId");

-- CreateIndex
CREATE INDEX "practice_attempts_publicationVersionId_idx" ON "practice_attempts"("publicationVersionId");

-- CreateIndex
CREATE INDEX "practice_answers_attemptId_idx" ON "practice_answers"("attemptId");

-- CreateIndex
CREATE UNIQUE INDEX "practice_answers_attemptId_slotId_key" ON "practice_answers"("attemptId", "slotId");

-- AddForeignKey
ALTER TABLE "practice_attempts" ADD CONSTRAINT "practice_attempts_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_attempts" ADD CONSTRAINT "practice_attempts_videoSourceId_fkey" FOREIGN KEY ("videoSourceId") REFERENCES "video_sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_attempts" ADD CONSTRAINT "practice_attempts_publicationVersionId_fkey" FOREIGN KEY ("publicationVersionId") REFERENCES "publication_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_answers" ADD CONSTRAINT "practice_answers_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "practice_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

