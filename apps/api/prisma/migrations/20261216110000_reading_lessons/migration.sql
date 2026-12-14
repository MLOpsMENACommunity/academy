-- AlterEnum
ALTER TYPE "LessonCompletionSource" ADD VALUE 'READ';
-- AlterTable
ALTER TABLE "CourseSession" ADD COLUMN     "readingAr" TEXT,
ADD COLUMN     "readingEn" TEXT;
-- CreateTable
CREATE TABLE "LessonReading" (
    "userId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "LessonReading_pkey" PRIMARY KEY ("userId","sessionId")
);
-- CreateIndex
CREATE INDEX "LessonReading_sessionId_idx" ON "LessonReading"("sessionId");
-- AddForeignKey
ALTER TABLE "LessonReading" ADD CONSTRAINT "LessonReading_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
-- AddForeignKey
ALTER TABLE "LessonReading" ADD CONSTRAINT "LessonReading_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "CourseSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;
