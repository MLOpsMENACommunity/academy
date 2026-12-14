-- Consultation offerings: named kinds of call per expert (paid and booked like any call, or
-- "request": the client sends a request and the team invoices by hand), and those requests.
-- Additive only: two new tables and three nullable columns, so the previous release keeps working.

-- CreateTable
CREATE TABLE "ConsultationOffering" (
    "id" TEXT NOT NULL,
    "consultantId" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "nameAr" TEXT NOT NULL,
    "descriptionEn" TEXT NOT NULL DEFAULT '',
    "descriptionAr" TEXT NOT NULL DEFAULT '',
    "mode" TEXT NOT NULL DEFAULT 'BOOK',
    "durationMin" INTEGER NOT NULL DEFAULT 60,
    "price" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EGP',
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConsultationOffering_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsultationRequest" (
    "id" TEXT NOT NULL,
    "consultantId" TEXT NOT NULL,
    "offeringId" TEXT,
    "offeringNameEn" TEXT NOT NULL,
    "offeringNameAr" TEXT NOT NULL,
    "price" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "phone" TEXT NOT NULL DEFAULT '',
    "message" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ConsultationRequest_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "ConsultationBooking" ADD COLUMN "offeringId" TEXT,
ADD COLUMN "offeringNameEn" TEXT,
ADD COLUMN "offeringNameAr" TEXT;

-- CreateIndex
CREATE INDEX "ConsultationOffering_consultantId_position_idx" ON "ConsultationOffering"("consultantId", "position");

-- CreateIndex
CREATE INDEX "ConsultationRequest_status_createdAt_idx" ON "ConsultationRequest"("status", "createdAt");

-- CreateIndex
CREATE INDEX "ConsultationRequest_userId_idx" ON "ConsultationRequest"("userId");

-- AddForeignKey
ALTER TABLE "ConsultationOffering" ADD CONSTRAINT "ConsultationOffering_consultantId_fkey" FOREIGN KEY ("consultantId") REFERENCES "ConsultantProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultationRequest" ADD CONSTRAINT "ConsultationRequest_consultantId_fkey" FOREIGN KEY ("consultantId") REFERENCES "ConsultantProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultationRequest" ADD CONSTRAINT "ConsultationRequest_offeringId_fkey" FOREIGN KEY ("offeringId") REFERENCES "ConsultationOffering"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultationRequest" ADD CONSTRAINT "ConsultationRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConsultationBooking" ADD CONSTRAINT "ConsultationBooking_offeringId_fkey" FOREIGN KEY ("offeringId") REFERENCES "ConsultationOffering"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Text plus CHECK constraints instead of new enums (docs/ENGINEERING.md).
ALTER TABLE "ConsultationOffering" ADD CONSTRAINT "ConsultationOffering_mode_check" CHECK ("mode" IN ('BOOK', 'REQUEST'));
ALTER TABLE "ConsultationOffering" ADD CONSTRAINT "ConsultationOffering_currency_check" CHECK ("currency" IN ('EGP', 'USD'));
ALTER TABLE "ConsultationOffering" ADD CONSTRAINT "ConsultationOffering_duration_check" CHECK ("durationMin" IN (30, 60));
ALTER TABLE "ConsultationOffering" ADD CONSTRAINT "ConsultationOffering_price_check" CHECK ("price" >= 1);
ALTER TABLE "ConsultationOffering" ADD CONSTRAINT "ConsultationOffering_book_egp_check" CHECK ("mode" <> 'BOOK' OR "currency" = 'EGP');
ALTER TABLE "ConsultationRequest" ADD CONSTRAINT "ConsultationRequest_status_check" CHECK ("status" IN ('NEW', 'CONTACTED', 'CLOSED'));
