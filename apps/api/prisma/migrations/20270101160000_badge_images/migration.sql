ALTER TABLE "Badge" ADD COLUMN "imageUrl" TEXT;

-- The built-in badges get their pictures (made with Gemini, shipped in apps/web/public/badges).
-- Admins can change or remove any of them in Admin → Points & badges.
UPDATE "Badge" SET "imageUrl" = '/badges/' || "code" || '.webp'
WHERE "imageUrl" IS NULL
  AND "code" IN ('certified', 'community-helper', 'finisher', 'perfect-score', 'speaker', 'top-course', 'top-performer', 'top-week');
