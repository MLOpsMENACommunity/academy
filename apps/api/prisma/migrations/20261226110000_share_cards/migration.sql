-- Share cards: results students choose to share publicly (LinkedIn, a link).
-- CreateEnum
CREATE TYPE "ShareKind" AS ENUM ('QUIZ', 'SPEED', 'DAILY', 'LIVE');

-- CreateTable
CREATE TABLE "ShareCard" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "ShareKind" NOT NULL,
    "sourceId" TEXT NOT NULL,
    "courseId" TEXT,
    "name" TEXT NOT NULL,
    "courseTitleEn" TEXT NOT NULL,
    "courseTitleAr" TEXT NOT NULL,
    "titleEn" TEXT NOT NULL DEFAULT '',
    "titleAr" TEXT NOT NULL DEFAULT '',
    "score" INTEGER NOT NULL,
    "right" INTEGER,
    "total" INTEGER,
    "rank" INTEGER,
    "players" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "ShareCard_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ShareCard_userId_idx" ON "ShareCard"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ShareCard_userId_kind_sourceId_key" ON "ShareCard"("userId", "kind", "sourceId");

-- AddForeignKey
ALTER TABLE "ShareCard" ADD CONSTRAINT "ShareCard_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShareCard" ADD CONSTRAINT "ShareCard_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;

