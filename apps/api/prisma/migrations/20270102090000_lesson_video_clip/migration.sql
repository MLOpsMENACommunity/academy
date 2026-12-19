-- Self-paced lessons can play only part of their video (one long recording split into parts).
ALTER TABLE "CourseSession" ADD COLUMN "videoStartSec" INTEGER;
ALTER TABLE "CourseSession" ADD COLUMN "videoEndSec" INTEGER;
