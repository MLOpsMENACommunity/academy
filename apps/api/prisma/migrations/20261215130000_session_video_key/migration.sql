-- AlterTable
ALTER TABLE "CourseSession" ADD COLUMN     "videoKey" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "CourseSession_videoKey_key" ON "CourseSession"("videoKey");

