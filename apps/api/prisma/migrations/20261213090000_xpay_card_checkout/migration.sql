-- CreateEnum
CREATE TYPE "CardCheckoutStatus" AS ENUM ('OPEN', 'PENDING', 'PAID', 'FAILED', 'EXPIRED', 'NEEDS_REFUND');

-- CreateTable
CREATE TABLE "CardCheckout" (
    "id" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "status" "CardCheckoutStatus" NOT NULL DEFAULT 'OPEN',
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EGP',
    "url" TEXT,
    "amountChargedMinor" INTEGER,
    "paymentIntentId" TEXT,
    "paymentMethodType" TEXT,
    "livemode" BOOLEAN NOT NULL DEFAULT false,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "paymentId" TEXT,
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CardCheckout_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "CardCheckout_sessionId_key" ON "CardCheckout"("sessionId");

-- CreateIndex
CREATE UNIQUE INDEX "CardCheckout_paymentId_key" ON "CardCheckout"("paymentId");

-- CreateIndex
CREATE INDEX "CardCheckout_applicationId_createdAt_idx" ON "CardCheckout"("applicationId", "createdAt");

-- CreateIndex
CREATE INDEX "CardCheckout_status_idx" ON "CardCheckout"("status");

-- AddForeignKey
ALTER TABLE "CardCheckout" ADD CONSTRAINT "CardCheckout_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "Application"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CardCheckout" ADD CONSTRAINT "CardCheckout_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

