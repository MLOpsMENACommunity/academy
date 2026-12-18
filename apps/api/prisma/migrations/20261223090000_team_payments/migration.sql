-- Admin → Team payments: the community team's payment details, encrypted by the API
-- (TEAM_DATA_KEY). Only admins with the new TEAM_PAYMENTS preset can read them.

-- AlterEnum
ALTER TYPE "AdminPermission" ADD VALUE 'TEAM_PAYMENTS';

-- CreateTable
CREATE TABLE "TeamPaymentDetail" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "instapay" TEXT,
    "bank" TEXT,
    "vodafoneCash" TEXT,
    "updatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TeamPaymentDetail_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TeamPaymentDetail_email_key" ON "TeamPaymentDetail"("email");

-- AddForeignKey
ALTER TABLE "TeamPaymentDetail" ADD CONSTRAINT "TeamPaymentDetail_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
