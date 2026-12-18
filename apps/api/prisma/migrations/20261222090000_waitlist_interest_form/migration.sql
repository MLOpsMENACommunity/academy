-- Interest form: visitors join the waiting list without an account (name, email, WhatsApp),
-- confirming their email through a link. Existing entries were already confirmed.
ALTER TABLE "CourseInterest" ADD COLUMN "name" TEXT;
ALTER TABLE "CourseInterest" ADD COLUMN "whatsapp" TEXT;
ALTER TABLE "CourseInterest" ADD COLUMN "confirmedAt" TIMESTAMP(3);
ALTER TABLE "CourseInterest" ADD COLUMN "confirmSentAt" TIMESTAMP(3);
UPDATE "CourseInterest" SET "confirmedAt" = "createdAt";
