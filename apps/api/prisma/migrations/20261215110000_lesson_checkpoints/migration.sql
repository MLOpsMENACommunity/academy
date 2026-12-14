
-- CreateTable
CREATE TABLE "LessonCheckpoint" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "atSec" INTEGER NOT NULL,
    "prompt" TEXT NOT NULL,
    "options" JSONB NOT NULL,
    "explanation" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LessonCheckpoint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LessonCheckpointAnswer" (
    "userId" TEXT NOT NULL,
    "checkpointId" TEXT NOT NULL,
    "wrong" INTEGER NOT NULL DEFAULT 0,
    "correctAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LessonCheckpointAnswer_pkey" PRIMARY KEY ("userId","checkpointId")
);

-- CreateIndex
CREATE INDEX "LessonCheckpoint_sessionId_atSec_idx" ON "LessonCheckpoint"("sessionId", "atSec");

-- CreateIndex
CREATE INDEX "LessonCheckpointAnswer_checkpointId_idx" ON "LessonCheckpointAnswer"("checkpointId");

-- AddForeignKey
ALTER TABLE "LessonCheckpoint" ADD CONSTRAINT "LessonCheckpoint_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "CourseSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonCheckpointAnswer" ADD CONSTRAINT "LessonCheckpointAnswer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LessonCheckpointAnswer" ADD CONSTRAINT "LessonCheckpointAnswer_checkpointId_fkey" FOREIGN KEY ("checkpointId") REFERENCES "LessonCheckpoint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

