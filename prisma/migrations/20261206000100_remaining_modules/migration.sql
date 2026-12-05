-- AlterTable
ALTER TABLE "ProjectSetting" ADD COLUMN     "smsApiUrl" TEXT,
                                ADD COLUMN     "smsApiKey" TEXT,
                                ADD COLUMN     "smsSenderId" TEXT,
                                ADD COLUMN     "partnerApiKey" TEXT,
                                ADD COLUMN     "attendanceApiUrl" TEXT,
                                ADD COLUMN     "attendanceApiKey" TEXT;

-- AlterTable
ALTER TABLE "Student" ADD COLUMN     "publicExamJson" JSONB,
                      ADD COLUMN     "idCardStatus" TEXT,
                      ADD COLUMN     "idCardPrintCount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Teacher" ADD COLUMN     "idCardStatus" TEXT,
                      ADD COLUMN     "idCardPrintCount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Staff" ADD COLUMN     "idCardStatus" TEXT,
                    ADD COLUMN     "idCardPrintCount" INTEGER NOT NULL DEFAULT 0;

-- CreateEnum
CREATE TYPE "MessageChannel" AS ENUM ('SMS', 'WHATSAPP');
CREATE TYPE "MessageStatus" AS ENUM ('QUEUED', 'SENT', 'FAILED');
CREATE TYPE "IdCardTarget" AS ENUM ('STUDENT', 'TEACHER', 'STAFF');
CREATE TYPE "AdmissionStatus" AS ENUM ('PENDING', 'PAID', 'SUBMITTED', 'SYNCED', 'REJECTED');

-- CreateTable
CREATE TABLE "MessageTemplate" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "channel" "MessageChannel" NOT NULL DEFAULT 'SMS',
    "body" TEXT NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MessageTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MessageLog" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "channel" "MessageChannel" NOT NULL DEFAULT 'SMS',
    "recipient" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" "MessageStatus" NOT NULL DEFAULT 'QUEUED',
    "reference" TEXT,
    "error" TEXT,
    "templateId" TEXT,
    "sentById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MessageLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IdCardTemplate" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "targetType" "IdCardTarget" NOT NULL DEFAULT 'STUDENT',
    "backgroundUrl" TEXT,
    "layout" JSONB,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IdCardTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdmissionCampaign" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "fee" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "startDate" TIMESTAMP(3),
    "endDate" TIMESTAMP(3),
    "isPublished" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdmissionCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdmissionForm" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "config" JSONB NOT NULL,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdmissionForm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdmissionApplicant" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "guardianMobile" TEXT,
    "email" TEXT,
    "photoUrl" TEXT,
    "className" TEXT,
    "roll" INTEGER,
    "studentCode" TEXT,
    "amountPaid" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "txnId" TEXT,
    "status" "AdmissionStatus" NOT NULL DEFAULT 'PENDING',
    "form" JSONB,
    "syncedStudentId" TEXT,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdmissionApplicant_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MessageTemplate_projectId_idx" ON "MessageTemplate"("projectId");
CREATE INDEX "MessageLog_projectId_createdAt_idx" ON "MessageLog"("projectId", "createdAt");
CREATE INDEX "IdCardTemplate_projectId_targetType_idx" ON "IdCardTemplate"("projectId", "targetType");
CREATE INDEX "AdmissionCampaign_projectId_deletedAt_idx" ON "AdmissionCampaign"("projectId", "deletedAt");
CREATE INDEX "AdmissionForm_projectId_idx" ON "AdmissionForm"("projectId");
CREATE INDEX "AdmissionApplicant_projectId_campaignId_status_idx" ON "AdmissionApplicant"("projectId", "campaignId", "status");

-- AddForeignKey
ALTER TABLE "MessageTemplate" ADD CONSTRAINT "MessageTemplate_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MessageLog" ADD CONSTRAINT "MessageLog_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "MessageLog" ADD CONSTRAINT "MessageLog_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "MessageTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "IdCardTemplate" ADD CONSTRAINT "IdCardTemplate_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AdmissionCampaign" ADD CONSTRAINT "AdmissionCampaign_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AdmissionCampaign" ADD CONSTRAINT "AdmissionCampaign_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Class"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "AdmissionForm" ADD CONSTRAINT "AdmissionForm_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AdmissionApplicant" ADD CONSTRAINT "AdmissionApplicant_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AdmissionApplicant" ADD CONSTRAINT "AdmissionApplicant_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "AdmissionCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AlterTable (campaign → dynamic form link)
ALTER TABLE "AdmissionCampaign" ADD COLUMN "formId" TEXT;
ALTER TABLE "AdmissionCampaign" ADD CONSTRAINT "AdmissionCampaign_formId_fkey" FOREIGN KEY ("formId") REFERENCES "AdmissionForm"("id") ON DELETE SET NULL ON UPDATE CASCADE;
