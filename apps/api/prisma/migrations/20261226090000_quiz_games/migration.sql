-- Quiz games: solo rounds (speed round, daily challenge), live games with a PIN, the
-- "Use in games" switch on quizzes and the GAME points reason.

-- CreateEnum
CREATE TYPE "GameMode" AS ENUM ('SPEED', 'DAILY');

-- CreateEnum
CREATE TYPE "LiveGameStatus" AS ENUM ('LOBBY', 'QUESTION', 'REVEAL', 'ENDED');

-- AlterEnum
ALTER TYPE "PointsReason" ADD VALUE 'GAME';

-- AlterTable
ALTER TABLE "Assessment" ADD COLUMN     "useInGames" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "GameRound" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "mode" "GameMode" NOT NULL,
    "dayKey" TEXT,
    "questionIds" TEXT[],
    "index" INTEGER NOT NULL DEFAULT 0,
    "shownAt" TIMESTAMP(3),
    "score" INTEGER NOT NULL DEFAULT 0,
    "streak" INTEGER NOT NULL DEFAULT 0,
    "bestStreak" INTEGER NOT NULL DEFAULT 0,
    "correctCount" INTEGER NOT NULL DEFAULT 0,
    "answers" JSONB NOT NULL DEFAULT '[]',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "GameRound_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LiveGame" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "hostId" TEXT,
    "pin" TEXT NOT NULL,
    "status" "LiveGameStatus" NOT NULL DEFAULT 'LOBBY',
    "questionIds" TEXT[],
    "secondsPerQuestion" INTEGER NOT NULL DEFAULT 20,
    "index" INTEGER NOT NULL DEFAULT -1,
    "questionStartedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "LiveGame_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LiveGamePlayer" (
    "gameId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "score" INTEGER NOT NULL DEFAULT 0,
    "streak" INTEGER NOT NULL DEFAULT 0,
    "correct" INTEGER NOT NULL DEFAULT 0,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LiveGamePlayer_pkey" PRIMARY KEY ("gameId","userId")
);

-- CreateTable
CREATE TABLE "LiveGameAnswer" (
    "gameId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "index" INTEGER NOT NULL,
    "optionId" TEXT NOT NULL,
    "correct" BOOLEAN NOT NULL,
    "points" INTEGER NOT NULL,
    "ms" INTEGER NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LiveGameAnswer_pkey" PRIMARY KEY ("gameId","userId","index")
);

-- CreateIndex
CREATE INDEX "GameRound_courseId_mode_dayKey_score_idx" ON "GameRound"("courseId", "mode", "dayKey", "score");

-- CreateIndex
CREATE INDEX "GameRound_userId_startedAt_idx" ON "GameRound"("userId", "startedAt");

-- CreateIndex
CREATE UNIQUE INDEX "GameRound_userId_courseId_mode_dayKey_key" ON "GameRound"("userId", "courseId", "mode", "dayKey");

-- CreateIndex
CREATE INDEX "LiveGame_pin_status_idx" ON "LiveGame"("pin", "status");

-- CreateIndex
CREATE INDEX "LiveGame_courseId_createdAt_idx" ON "LiveGame"("courseId", "createdAt");

-- CreateIndex
CREATE INDEX "LiveGamePlayer_gameId_score_idx" ON "LiveGamePlayer"("gameId", "score");

-- CreateIndex
CREATE INDEX "LiveGamePlayer_userId_idx" ON "LiveGamePlayer"("userId");

-- AddForeignKey
ALTER TABLE "GameRound" ADD CONSTRAINT "GameRound_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GameRound" ADD CONSTRAINT "GameRound_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LiveGame" ADD CONSTRAINT "LiveGame_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LiveGame" ADD CONSTRAINT "LiveGame_hostId_fkey" FOREIGN KEY ("hostId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LiveGamePlayer" ADD CONSTRAINT "LiveGamePlayer_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "LiveGame"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LiveGamePlayer" ADD CONSTRAINT "LiveGamePlayer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LiveGameAnswer" ADD CONSTRAINT "LiveGameAnswer_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "LiveGame"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A PIN names one game until that game ends.
CREATE UNIQUE INDEX "LiveGame_open_pin_key" ON "LiveGame"("pin") WHERE "status" <> 'ENDED';
