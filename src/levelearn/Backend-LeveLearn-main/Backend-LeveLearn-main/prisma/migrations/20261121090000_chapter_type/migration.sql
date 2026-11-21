-- ADR-0019: jenis chapter (Materi Biasa / Materi Video)
CREATE TYPE "ChapterType" AS ENUM ('REGULAR', 'VIDEO');

ALTER TABLE "chapters" ADD COLUMN "type" "ChapterType" NOT NULL DEFAULT 'REGULAR';
