-- Placement test attempts. Additive only: a new table the previous release never reads.

-- CreateTable
CREATE TABLE "PlacementAttempt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "startLevel" INTEGER NOT NULL,
    "selfRating" INTEGER,
    "items" JSONB NOT NULL DEFAULT '[]',
    "answered" INTEGER NOT NULL DEFAULT 0,
    "openKey" TEXT,
    "pageLeftCount" INTEGER NOT NULL DEFAULT 0,
    "pageLeftAt" TIMESTAMP(3),
    "copyCount" INTEGER NOT NULL DEFAULT 0,
    "copyAt" TIMESTAMP(3),
    "resultLevel" INTEGER,
    "score" INTEGER,
    "timedOut" BOOLEAN NOT NULL DEFAULT false,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "PlacementAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PlacementAttempt_userId_domain_startedAt_idx" ON "PlacementAttempt"("userId", "domain", "startedAt");

-- One unfinished attempt per user and domain: openKey is "<userId>:<domain>" until it finishes.
CREATE UNIQUE INDEX "PlacementAttempt_openKey_key" ON "PlacementAttempt"("openKey");

-- AddForeignKey
ALTER TABLE "PlacementAttempt" ADD CONSTRAINT "PlacementAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Limits (the API keeps to the same).
ALTER TABLE "PlacementAttempt" ADD CONSTRAINT "PlacementAttempt_levels_check" CHECK ("startLevel" BETWEEN 1 AND 4 AND ("resultLevel" IS NULL OR "resultLevel" BETWEEN 0 AND 4));
ALTER TABLE "PlacementAttempt" ADD CONSTRAINT "PlacementAttempt_score_check" CHECK ("score" IS NULL OR "score" BETWEEN 0 AND 100);
ALTER TABLE "PlacementAttempt" ADD CONSTRAINT "PlacementAttempt_selfRating_check" CHECK ("selfRating" IS NULL OR "selfRating" BETWEEN 1 AND 5);
