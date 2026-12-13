-- Self-paced lessons: what the student really played (seeks don't count), so a lesson completes
-- only once 95% of its video has been watched.
ALTER TABLE "LessonWatch" ADD COLUMN "watchedRanges" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "LessonWatch" ADD COLUMN "watchedSec" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "LessonWatch" ADD COLUMN "maxReachedSec" INTEGER NOT NULL DEFAULT 0;
