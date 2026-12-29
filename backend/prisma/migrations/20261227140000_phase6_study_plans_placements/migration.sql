-- Phase 6: StudyPlans & PlacementChecks persistence tables (no existing tables altered or dropped)

-- CreateEnum
CREATE TYPE "EligibilityStatus" AS ENUM ('ELIGIBLE', 'NOT_ELIGIBLE', 'NEEDS_MORE_INFO');

-- CreateTable: StudyPlans
CREATE TABLE "StudyPlans" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "documentId" TEXT,
  "subject" TEXT NOT NULL,
  "daysRemaining" INTEGER NOT NULL,
  "hoursPerDay" INTEGER NOT NULL,
  "examDate" TIMESTAMP(3),
  "difficulty" TEXT NOT NULL DEFAULT 'Balanced',
  "planData" JSONB NOT NULL,
  "sources" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "StudyPlans_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "StudyPlans_days_check" CHECK ("daysRemaining" >= 1 AND "daysRemaining" <= 365),
  CONSTRAINT "StudyPlans_hours_check" CHECK ("hoursPerDay" >= 1 AND "hoursPerDay" <= 24)
);

-- CreateTable: PlacementChecks
CREATE TABLE "PlacementChecks" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "documentId" TEXT,
  "companyName" TEXT NOT NULL,
  "status" "EligibilityStatus" NOT NULL,
  "summary" TEXT NOT NULL,
  "reasons" JSONB NOT NULL,
  "missingCriteria" JSONB NOT NULL,
  "skillGaps" JSONB NOT NULL,
  "recommendedTopics" JSONB NOT NULL,
  "extractedCriteria" JSONB NOT NULL,
  "sources" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "PlacementChecks_pkey" PRIMARY KEY ("id")
);

-- Indexes
CREATE INDEX "StudyPlans_userId_createdAt_idx" ON "StudyPlans"("userId", "createdAt");
CREATE INDEX "PlacementChecks_userId_createdAt_idx" ON "PlacementChecks"("userId", "createdAt");
CREATE INDEX "PlacementChecks_userId_status_idx" ON "PlacementChecks"("userId", "status");

-- Foreign Keys
ALTER TABLE "StudyPlans"
  ADD CONSTRAINT "StudyPlans_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "Users"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StudyPlans"
  ADD CONSTRAINT "StudyPlans_documentId_fkey"
  FOREIGN KEY ("documentId") REFERENCES "Documents"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "PlacementChecks"
  ADD CONSTRAINT "PlacementChecks_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "Users"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "PlacementChecks"
  ADD CONSTRAINT "PlacementChecks_documentId_fkey"
  FOREIGN KEY ("documentId") REFERENCES "Documents"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
