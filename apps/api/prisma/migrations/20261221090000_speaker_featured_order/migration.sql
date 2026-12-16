-- Admin → Speakers "Order on the home page": senior speakers first on the home page and /speakers.
ALTER TABLE "Instructor" ADD COLUMN "featuredOrder" INTEGER;
