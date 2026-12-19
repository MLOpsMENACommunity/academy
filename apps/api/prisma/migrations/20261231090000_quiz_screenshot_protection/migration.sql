-- Quizzes: a per-question timer, and possible-cheating signals per attempt.
ALTER TABLE "Assessment" ADD COLUMN "secondsPerQuestion" INTEGER;

ALTER TABLE "Submission" ADD COLUMN "questionIndex" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "questionStartedAt" TIMESTAMP(3),
ADD COLUMN "pageLeftCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "pageLeftAt" TIMESTAMP(3),
ADD COLUMN "copyCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "copyAt" TIMESTAMP(3),
ADD COLUMN "screenshotCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "screenshotAt" TIMESTAMP(3);
