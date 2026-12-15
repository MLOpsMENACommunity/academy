-- Placement test question bank. Additive only: a new table the previous release never reads.

-- CreateTable
CREATE TABLE "PlacementQuestion" (
    "id" TEXT NOT NULL,
    "domain" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "subtopic" TEXT,
    "kind" "QuizQuestionKind" NOT NULL,
    "promptEn" TEXT NOT NULL,
    "explanationEn" TEXT,
    "options" JSONB NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlacementQuestion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PlacementQuestion_domain_level_active_idx" ON "PlacementQuestion"("domain", "level", "active");

-- Limits (the API validates the same; these keep bad rows out whatever writes them).
ALTER TABLE "PlacementQuestion" ADD CONSTRAINT "PlacementQuestion_level_check" CHECK ("level" BETWEEN 1 AND 4);
ALTER TABLE "PlacementQuestion" ADD CONSTRAINT "PlacementQuestion_subtopic_check" CHECK ("subtopic" IS NULL OR char_length("subtopic") <= 60);
ALTER TABLE "PlacementQuestion" ADD CONSTRAINT "PlacementQuestion_domain_check" CHECK (char_length("domain") BETWEEN 1 AND 40);
