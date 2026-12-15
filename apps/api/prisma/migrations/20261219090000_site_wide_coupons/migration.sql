-- Site-wide coupons (FEATURES.md 4.5): a coupon with no course works on every paid course.
ALTER TABLE "Coupon" ALTER COLUMN "courseId" DROP NOT NULL;

-- A site-wide code is unique among site-wide codes (the (courseId, code) unique index ignores NULLs).
CREATE UNIQUE INDEX "Coupon_site_code_key" ON "Coupon"("code") WHERE "courseId" IS NULL;
