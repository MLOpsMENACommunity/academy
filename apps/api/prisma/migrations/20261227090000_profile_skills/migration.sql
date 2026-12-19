-- Profile pages redesign: speakers get a skills list (set in Admin → Speakers), and students
-- can show their rated skills on their public page (off until they turn it on).
-- AlterTable
ALTER TABLE "Instructor" ADD COLUMN "skills" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "PublicProfile" ADD COLUMN "showSkills" BOOLEAN NOT NULL DEFAULT false;
