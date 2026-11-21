-- CreateEnum
CREATE TYPE "VideoStatus" AS ENUM ('UPLOADED', 'PROCESSING', 'READY_FOR_REVIEW', 'FAILED', 'PUBLISHED');

-- CreateEnum
CREATE TYPE "JobStage" AS ENUM ('QUEUED', 'TRANSCRIBING', 'SEGMENTING', 'EXTRACTING_FRAMES', 'GENERATING', 'VALIDATING', 'DONE', 'FAILED');

-- CreateEnum
CREATE TYPE "MaterialGroup" AS ENUM ('FORMULA_INTERPRETASI', 'EKUIVALENSI_TABLEAUX', 'DEDUKSI_GENTZEN', 'DEDUKSI_HILBERT', 'RESOLUSI', 'BDD');

-- CreateEnum
CREATE TYPE "SegmentStatus" AS ENUM ('PENDING', 'GENERATED', 'FAILED');

-- CreateEnum
CREATE TYPE "SlotStatus" AS ENUM ('OK', 'GENERATION_FAILED', 'INVALID_STRUCTURE', 'INSUFFICIENT_CONTEXT', 'DUPLICATE');

-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('DRAFT', 'APPROVED', 'NEEDS_REVISION', 'REJECTED');

-- CreateEnum
CREATE TYPE "VersionSource" AS ENUM ('MODEL_RAW', 'INSTRUCTOR_EDIT');

-- CreateEnum
CREATE TYPE "ModelTask" AS ENUM ('ASR', 'SEGMENTATION', 'QG', 'AE');

-- CreateTable
CREATE TABLE "video_sources" (
    "id" SERIAL NOT NULL,
    "courseId" INTEGER NOT NULL,
    "chapterId" INTEGER,
    "title" TEXT NOT NULL,
    "materialGroup" "MaterialGroup" NOT NULL,
    "originalFileName" TEXT NOT NULL,
    "filePath" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" BIGINT NOT NULL,
    "sha256" VARCHAR(64) NOT NULL,
    "durationSec" DOUBLE PRECISION NOT NULL,
    "permissionConfirmed" BOOLEAN NOT NULL DEFAULT false,
    "status" "VideoStatus" NOT NULL DEFAULT 'UPLOADED',
    "uploadedById" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "video_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "processing_jobs" (
    "id" SERIAL NOT NULL,
    "videoSourceId" INTEGER NOT NULL,
    "stage" "JobStage" NOT NULL DEFAULT 'QUEUED',
    "progress" INTEGER NOT NULL DEFAULT 0,
    "statusMessage" TEXT,
    "errorMessage" TEXT,
    "failedStage" "JobStage",
    "attempt" INTEGER NOT NULL DEFAULT 1,
    "workerId" TEXT,
    "heartbeatAt" TIMESTAMP(3),
    "queuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "processing_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "model_runs" (
    "id" SERIAL NOT NULL,
    "jobId" INTEGER NOT NULL,
    "attempt" INTEGER NOT NULL DEFAULT 1,
    "task" "ModelTask" NOT NULL,
    "mode" TEXT,
    "config" JSONB NOT NULL,
    "durationMs" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "model_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transcript_chunks" (
    "id" SERIAL NOT NULL,
    "videoSourceId" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "startSec" DOUBLE PRECISION NOT NULL,
    "endSec" DOUBLE PRECISION NOT NULL,
    "text" TEXT NOT NULL,
    "version" TEXT NOT NULL DEFAULT 'ASR_RAW',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transcript_chunks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "video_segments" (
    "id" SERIAL NOT NULL,
    "videoSourceId" INTEGER NOT NULL,
    "index" INTEGER NOT NULL,
    "startSec" DOUBLE PRECISION NOT NULL,
    "endSec" DOUBLE PRECISION NOT NULL,
    "topic" TEXT,
    "chunkStart" TEXT NOT NULL,
    "chunkEnd" TEXT NOT NULL,
    "status" "SegmentStatus" NOT NULL DEFAULT 'PENDING',
    "failureReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "video_segments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "segment_frames" (
    "id" SERIAL NOT NULL,
    "segmentId" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "tAbsSec" DOUBLE PRECISION NOT NULL,
    "filePath" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "segment_frames_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_slots" (
    "id" SERIAL NOT NULL,
    "segmentId" INTEGER NOT NULL,
    "slotIndex" INTEGER NOT NULL,
    "modelRunId" INTEGER,
    "status" "SlotStatus" NOT NULL,
    "reason" TEXT,
    "parseStatus" TEXT NOT NULL,
    "rawResponse" TEXT NOT NULL,
    "reviewStatus" "ReviewStatus" NOT NULL DEFAULT 'DRAFT',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "question_slots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_versions" (
    "id" SERIAL NOT NULL,
    "slotId" INTEGER NOT NULL,
    "versionNo" INTEGER NOT NULL,
    "source" "VersionSource" NOT NULL,
    "qid" TEXT,
    "stimulus" TEXT,
    "stem" TEXT NOT NULL,
    "options" JSONB NOT NULL,
    "answerKey" VARCHAR(1) NOT NULL,
    "concept" TEXT,
    "cognitiveTarget" TEXT,
    "evidenceIds" JSONB,
    "editedById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "question_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "explanation_versions" (
    "id" SERIAL NOT NULL,
    "slotId" INTEGER NOT NULL,
    "versionNo" INTEGER NOT NULL,
    "source" "VersionSource" NOT NULL,
    "modelRunId" INTEGER,
    "rawResponse" TEXT,
    "parseStatus" TEXT,
    "status" TEXT,
    "principle" TEXT,
    "steps" JSONB,
    "conclusion" TEXT,
    "distractorExplanations" JSONB,
    "evidenceIds" JSONB,
    "failureReason" TEXT,
    "wordCount" INTEGER NOT NULL DEFAULT 0,
    "overLimit" BOOLEAN NOT NULL DEFAULT false,
    "editedById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "explanation_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "review_records" (
    "id" SERIAL NOT NULL,
    "slotId" INTEGER NOT NULL,
    "reviewerId" INTEGER NOT NULL,
    "decision" "ReviewStatus" NOT NULL,
    "reason" TEXT,
    "questionVersionId" INTEGER,
    "explanationVersionId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "review_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "publication_versions" (
    "id" SERIAL NOT NULL,
    "videoSourceId" INTEGER NOT NULL,
    "assessmentId" INTEGER,
    "items" JSONB NOT NULL,
    "publishedById" INTEGER NOT NULL,
    "publishedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "publication_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "video_sources_courseId_idx" ON "video_sources"("courseId");

-- CreateIndex
CREATE INDEX "video_sources_status_idx" ON "video_sources"("status");

-- CreateIndex
CREATE INDEX "video_sources_uploadedById_idx" ON "video_sources"("uploadedById");

-- CreateIndex
CREATE UNIQUE INDEX "video_sources_courseId_sha256_key" ON "video_sources"("courseId", "sha256");

-- CreateIndex
CREATE INDEX "processing_jobs_videoSourceId_idx" ON "processing_jobs"("videoSourceId");

-- CreateIndex
CREATE INDEX "processing_jobs_stage_idx" ON "processing_jobs"("stage");

-- CreateIndex
CREATE INDEX "model_runs_jobId_idx" ON "model_runs"("jobId");

-- CreateIndex
CREATE INDEX "transcript_chunks_videoSourceId_idx" ON "transcript_chunks"("videoSourceId");

-- CreateIndex
CREATE UNIQUE INDEX "transcript_chunks_videoSourceId_version_code_key" ON "transcript_chunks"("videoSourceId", "version", "code");

-- CreateIndex
CREATE INDEX "video_segments_videoSourceId_idx" ON "video_segments"("videoSourceId");

-- CreateIndex
CREATE INDEX "video_segments_status_idx" ON "video_segments"("status");

-- CreateIndex
CREATE UNIQUE INDEX "video_segments_videoSourceId_index_key" ON "video_segments"("videoSourceId", "index");

-- CreateIndex
CREATE INDEX "segment_frames_segmentId_idx" ON "segment_frames"("segmentId");

-- CreateIndex
CREATE UNIQUE INDEX "segment_frames_segmentId_code_key" ON "segment_frames"("segmentId", "code");

-- CreateIndex
CREATE INDEX "question_slots_segmentId_idx" ON "question_slots"("segmentId");

-- CreateIndex
CREATE INDEX "question_slots_status_idx" ON "question_slots"("status");

-- CreateIndex
CREATE INDEX "question_slots_reviewStatus_idx" ON "question_slots"("reviewStatus");

-- CreateIndex
CREATE UNIQUE INDEX "question_slots_segmentId_slotIndex_key" ON "question_slots"("segmentId", "slotIndex");

-- CreateIndex
CREATE INDEX "question_versions_slotId_idx" ON "question_versions"("slotId");

-- CreateIndex
CREATE UNIQUE INDEX "question_versions_slotId_versionNo_key" ON "question_versions"("slotId", "versionNo");

-- CreateIndex
CREATE INDEX "explanation_versions_slotId_idx" ON "explanation_versions"("slotId");

-- CreateIndex
CREATE UNIQUE INDEX "explanation_versions_slotId_versionNo_key" ON "explanation_versions"("slotId", "versionNo");

-- CreateIndex
CREATE INDEX "review_records_slotId_idx" ON "review_records"("slotId");

-- CreateIndex
CREATE INDEX "review_records_reviewerId_idx" ON "review_records"("reviewerId");

-- CreateIndex
CREATE INDEX "publication_versions_videoSourceId_idx" ON "publication_versions"("videoSourceId");

-- AddForeignKey
ALTER TABLE "video_sources" ADD CONSTRAINT "video_sources_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "video_sources" ADD CONSTRAINT "video_sources_chapterId_fkey" FOREIGN KEY ("chapterId") REFERENCES "chapters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "video_sources" ADD CONSTRAINT "video_sources_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "processing_jobs" ADD CONSTRAINT "processing_jobs_videoSourceId_fkey" FOREIGN KEY ("videoSourceId") REFERENCES "video_sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "model_runs" ADD CONSTRAINT "model_runs_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "processing_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transcript_chunks" ADD CONSTRAINT "transcript_chunks_videoSourceId_fkey" FOREIGN KEY ("videoSourceId") REFERENCES "video_sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "video_segments" ADD CONSTRAINT "video_segments_videoSourceId_fkey" FOREIGN KEY ("videoSourceId") REFERENCES "video_sources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "segment_frames" ADD CONSTRAINT "segment_frames_segmentId_fkey" FOREIGN KEY ("segmentId") REFERENCES "video_segments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_slots" ADD CONSTRAINT "question_slots_segmentId_fkey" FOREIGN KEY ("segmentId") REFERENCES "video_segments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_slots" ADD CONSTRAINT "question_slots_modelRunId_fkey" FOREIGN KEY ("modelRunId") REFERENCES "model_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_versions" ADD CONSTRAINT "question_versions_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "question_slots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_versions" ADD CONSTRAINT "question_versions_editedById_fkey" FOREIGN KEY ("editedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "explanation_versions" ADD CONSTRAINT "explanation_versions_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "question_slots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "explanation_versions" ADD CONSTRAINT "explanation_versions_modelRunId_fkey" FOREIGN KEY ("modelRunId") REFERENCES "model_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "explanation_versions" ADD CONSTRAINT "explanation_versions_editedById_fkey" FOREIGN KEY ("editedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_records" ADD CONSTRAINT "review_records_slotId_fkey" FOREIGN KEY ("slotId") REFERENCES "question_slots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_records" ADD CONSTRAINT "review_records_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_records" ADD CONSTRAINT "review_records_questionVersionId_fkey" FOREIGN KEY ("questionVersionId") REFERENCES "question_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_records" ADD CONSTRAINT "review_records_explanationVersionId_fkey" FOREIGN KEY ("explanationVersionId") REFERENCES "explanation_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "publication_versions" ADD CONSTRAINT "publication_versions_videoSourceId_fkey" FOREIGN KEY ("videoSourceId") REFERENCES "video_sources"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "publication_versions" ADD CONSTRAINT "publication_versions_publishedById_fkey" FOREIGN KEY ("publishedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
