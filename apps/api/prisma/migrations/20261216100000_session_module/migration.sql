-- Lessons grouped under the course outline's modules (1-based position in Course.outline). Additive.
ALTER TABLE "CourseSession" ADD COLUMN "module" INTEGER;
