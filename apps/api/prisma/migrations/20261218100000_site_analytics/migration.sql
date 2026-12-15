-- CreateEnum
CREATE TYPE "SiteDevice" AS ENUM ('MOBILE', 'TABLET', 'DESKTOP');

-- AlterEnum
ALTER TYPE "AdminPermission" ADD VALUE 'ANALYTICS';

-- AlterEnum
ALTER TYPE "FunnelEvent" ADD VALUE 'PAYMENT_PAGE_VIEW' BEFORE 'PAYMENT_SUBMITTED';

-- CreateTable
CREATE TABLE "SitePageView" (
    "id" TEXT NOT NULL,
    "visitorId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "userId" TEXT,
    "path" TEXT NOT NULL,
    "locale" "Locale" NOT NULL,
    "device" "SiteDevice" NOT NULL,
    "viewportWidth" INTEGER NOT NULL,
    "referrerHost" TEXT,
    "utmSource" TEXT,
    "utmMedium" TEXT,
    "utmCampaign" TEXT,
    "country" TEXT,
    "scrollPct" INTEGER NOT NULL DEFAULT 0,
    "durationMs" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SitePageView_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SitePageClick" (
    "id" TEXT NOT NULL,
    "viewId" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "locale" "Locale" NOT NULL,
    "device" "SiteDevice" NOT NULL,
    "x" INTEGER NOT NULL,
    "y" INTEGER NOT NULL,
    "pageHeight" INTEGER NOT NULL,
    "label" TEXT,
    "tag" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SitePageClick_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SitePageView_createdAt_idx" ON "SitePageView"("createdAt");

-- CreateIndex
CREATE INDEX "SitePageView_path_createdAt_idx" ON "SitePageView"("path", "createdAt");

-- CreateIndex
CREATE INDEX "SitePageView_userId_createdAt_idx" ON "SitePageView"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "SitePageView_visitorId_createdAt_idx" ON "SitePageView"("visitorId", "createdAt");

-- CreateIndex
CREATE INDEX "SitePageClick_path_locale_device_createdAt_idx" ON "SitePageClick"("path", "locale", "device", "createdAt");

-- CreateIndex
CREATE INDEX "SitePageClick_createdAt_idx" ON "SitePageClick"("createdAt");

-- AddForeignKey
ALTER TABLE "SitePageView" ADD CONSTRAINT "SitePageView_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SitePageClick" ADD CONSTRAINT "SitePageClick_viewId_fkey" FOREIGN KEY ("viewId") REFERENCES "SitePageView"("id") ON DELETE CASCADE ON UPDATE CASCADE;

