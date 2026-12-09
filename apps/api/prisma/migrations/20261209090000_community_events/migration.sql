-- CreateEnum
CREATE TYPE "EventMode" AS ENUM ('ONLINE', 'OFFLINE', 'HYBRID');

-- CreateEnum
CREATE TYPE "EventKind" AS ENUM ('WORKSHOP', 'BOOTCAMP', 'CONFERENCE', 'MEETUP', 'TALK');

-- CreateEnum
CREATE TYPE "EventAttendanceSource" AS ENUM ('CHECK_IN', 'ADMIN');

-- CreateEnum
CREATE TYPE "EventProjectStatus" AS ENUM ('SUBMITTED', 'CHANGES_REQUESTED', 'GRADED');

-- AlterTable
ALTER TABLE "LiveEvent" ADD COLUMN     "attendanceCertificate" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "checkInClosesAt" TIMESTAMP(3),
ADD COLUMN     "checkInCode" TEXT,
ADD COLUMN     "checkInOpensAt" TIMESTAMP(3),
ADD COLUMN     "city" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "inEvents" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "kind" "EventKind",
ADD COLUMN     "mode" "EventMode" NOT NULL DEFAULT 'ONLINE',
ADD COLUMN     "partnerName" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "projectBriefAr" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "projectBriefEn" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "projectDataKey" TEXT,
ADD COLUMN     "projectDataName" TEXT,
ADD COLUMN     "projectDeadline" TIMESTAMP(3),
ADD COLUMN     "projectEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "projectPassScore" INTEGER,
ADD COLUMN     "projectRubric" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "shareBackgroundKey" TEXT,
ADD COLUMN     "shareTemplate" TEXT NOT NULL DEFAULT 'classic',
ADD COLUMN     "shareTextEn" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "tracks" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "venueAr" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "venueEn" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "venueMapUrl" TEXT;

-- CreateTable
CREATE TABLE "EventAttendance" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "headline" TEXT NOT NULL DEFAULT '',
    "linkedinUrl" TEXT,
    "photoKey" TEXT,
    "tracks" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "source" "EventAttendanceSource" NOT NULL DEFAULT 'CHECK_IN',
    "addedById" TEXT,
    "checkedInAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventAttendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventProjectSubmission" (
    "id" TEXT NOT NULL,
    "attendanceId" TEXT NOT NULL,
    "repoUrl" TEXT NOT NULL,
    "demoUrl" TEXT,
    "extraUrl" TEXT,
    "notes" TEXT NOT NULL DEFAULT '',
    "status" "EventProjectStatus" NOT NULL DEFAULT 'SUBMITTED',
    "rubricScores" JSONB NOT NULL DEFAULT '{}',
    "score" INTEGER,
    "feedback" TEXT NOT NULL DEFAULT '',
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "gradedAt" TIMESTAMP(3),
    "gradedById" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventProjectSubmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventCertificate" (
    "id" TEXT NOT NULL,
    "attendanceId" TEXT NOT NULL,
    "kind" "CertificateKind" NOT NULL,
    "serial" TEXT NOT NULL,
    "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "issuedById" TEXT,
    "revokedAt" TIMESTAMP(3),
    "revokeReason" TEXT,
    "grade" TEXT,
    "nameOnCertificate" TEXT NOT NULL,
    "eventTitleEn" TEXT NOT NULL,
    "eventTitleAr" TEXT NOT NULL,
    "trackNames" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "pdfKey" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventCertificate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventShareCard" (
    "id" TEXT NOT NULL,
    "attendanceId" TEXT NOT NULL,
    "imageKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EventShareCard_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EventAttendance_userId_idx" ON "EventAttendance"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "EventAttendance_eventId_userId_key" ON "EventAttendance"("eventId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "EventProjectSubmission_attendanceId_key" ON "EventProjectSubmission"("attendanceId");

-- CreateIndex
CREATE INDEX "EventProjectSubmission_status_idx" ON "EventProjectSubmission"("status");

-- CreateIndex
CREATE UNIQUE INDEX "EventCertificate_serial_key" ON "EventCertificate"("serial");

-- CreateIndex
CREATE INDEX "EventCertificate_issuedAt_idx" ON "EventCertificate"("issuedAt");

-- CreateIndex
CREATE UNIQUE INDEX "EventCertificate_attendanceId_kind_key" ON "EventCertificate"("attendanceId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "EventShareCard_attendanceId_key" ON "EventShareCard"("attendanceId");

-- CreateIndex
CREATE INDEX "LiveEvent_inEvents_mode_startsAt_idx" ON "LiveEvent"("inEvents", "mode", "startsAt");

-- AddForeignKey
ALTER TABLE "EventAttendance" ADD CONSTRAINT "EventAttendance_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "LiveEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventAttendance" ADD CONSTRAINT "EventAttendance_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventAttendance" ADD CONSTRAINT "EventAttendance_addedById_fkey" FOREIGN KEY ("addedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventProjectSubmission" ADD CONSTRAINT "EventProjectSubmission_attendanceId_fkey" FOREIGN KEY ("attendanceId") REFERENCES "EventAttendance"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventProjectSubmission" ADD CONSTRAINT "EventProjectSubmission_gradedById_fkey" FOREIGN KEY ("gradedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventCertificate" ADD CONSTRAINT "EventCertificate_attendanceId_fkey" FOREIGN KEY ("attendanceId") REFERENCES "EventAttendance"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventCertificate" ADD CONSTRAINT "EventCertificate_issuedById_fkey" FOREIGN KEY ("issuedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventShareCard" ADD CONSTRAINT "EventShareCard_attendanceId_fkey" FOREIGN KEY ("attendanceId") REFERENCES "EventAttendance"("id") ON DELETE CASCADE ON UPDATE CASCADE;

