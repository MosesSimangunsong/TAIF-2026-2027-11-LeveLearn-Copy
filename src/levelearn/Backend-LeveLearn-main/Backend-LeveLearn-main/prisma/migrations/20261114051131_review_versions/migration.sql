-- AlterTable
ALTER TABLE "question_slots" ADD COLUMN     "filledManually" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "review_records" ADD COLUMN     "checklist" JSONB;
