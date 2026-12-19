-- The academy-wide leaderboard: its own opt-in (off by default), separate from each course board.
ALTER TABLE "Profile" ADD COLUMN "showOnAcademyBoard" BOOLEAN NOT NULL DEFAULT false;
