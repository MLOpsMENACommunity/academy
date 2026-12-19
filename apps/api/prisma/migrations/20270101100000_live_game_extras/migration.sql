-- Live game extras: team mode, multiple-select answers, quick polls and word clouds.
-- CreateEnum
CREATE TYPE "LivePollKind" AS ENUM ('POLL', 'WORDS');

-- AlterTable
ALTER TABLE "LiveGame" ADD COLUMN     "pollId" TEXT,
ADD COLUMN     "teams" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "LiveGameAnswer" ADD COLUMN     "optionIds" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "LiveGamePlayer" ADD COLUMN     "team" INTEGER;

-- CreateTable
CREATE TABLE "LivePoll" (
    "id" TEXT NOT NULL,
    "gameId" TEXT NOT NULL,
    "kind" "LivePollKind" NOT NULL,
    "prompt" TEXT NOT NULL,
    "options" TEXT[],
    "hiddenWords" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),

    CONSTRAINT "LivePoll_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LivePollAnswer" (
    "pollId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "option" INTEGER,
    "word" TEXT,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LivePollAnswer_pkey" PRIMARY KEY ("pollId","userId")
);

-- CreateIndex
CREATE INDEX "LivePoll_gameId_createdAt_idx" ON "LivePoll"("gameId", "createdAt");

-- CreateIndex
CREATE INDEX "LivePollAnswer_pollId_word_idx" ON "LivePollAnswer"("pollId", "word");

-- CreateIndex
CREATE INDEX "LivePollAnswer_userId_idx" ON "LivePollAnswer"("userId");

-- AddForeignKey
ALTER TABLE "LivePoll" ADD CONSTRAINT "LivePoll_gameId_fkey" FOREIGN KEY ("gameId") REFERENCES "LiveGame"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LivePollAnswer" ADD CONSTRAINT "LivePollAnswer_pollId_fkey" FOREIGN KEY ("pollId") REFERENCES "LivePoll"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LivePollAnswer" ADD CONSTRAINT "LivePollAnswer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Answers given before this change picked one option.
UPDATE "LiveGameAnswer" SET "optionIds" = ARRAY["optionId"] WHERE "optionId" <> 'none';
