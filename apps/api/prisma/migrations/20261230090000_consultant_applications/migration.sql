-- Speakers ask to offer consultations from their own page; the speakers team approves or denies.
-- Experts the admins set up before this are approved. Approved experts switch their own listing
-- on and off and make their own promo codes (ConsultationCoupon.createdByExpert).

-- AlterTable
ALTER TABLE "ConsultantProfile" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'APPROVED',
ADD COLUMN "applicationMessage" TEXT NOT NULL DEFAULT '',
ADD COLUMN "appliedAt" TIMESTAMP(3),
ADD COLUMN "decisionNote" TEXT,
ADD COLUMN "reviewedAt" TIMESTAMP(3);

-- Text plus CHECK constraints instead of new enums (docs/ENGINEERING.md).
ALTER TABLE "ConsultantProfile" ADD CONSTRAINT "ConsultantProfile_status_check" CHECK ("status" IN ('PENDING', 'APPROVED', 'DENIED'));
-- Only an approved expert can be listed.
ALTER TABLE "ConsultantProfile" ADD CONSTRAINT "ConsultantProfile_listed_check" CHECK (NOT "enabled" OR "status" = 'APPROVED');

-- AlterTable
ALTER TABLE "ConsultationCoupon" ADD COLUMN "createdByExpert" BOOLEAN NOT NULL DEFAULT false;
