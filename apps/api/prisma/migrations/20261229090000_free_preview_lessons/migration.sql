-- Free sample lessons (FEATURES.md 2.1): a lesson the course team marks free can be watched or read
-- by anyone from the course page. Additive; every existing lesson stays enrolled-only.
ALTER TABLE "CourseSession" ADD COLUMN "freePreview" BOOLEAN NOT NULL DEFAULT false;
