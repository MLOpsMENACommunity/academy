-- Admin → Speakers "Show on the speakers page": list a speaker on /speakers before they have a public course or session.
ALTER TABLE "Instructor" ADD COLUMN "showOnSpeakersPage" BOOLEAN NOT NULL DEFAULT false;
