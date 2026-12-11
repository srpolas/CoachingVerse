-- AlterTable
ALTER TABLE "AdmissionApplicant" ADD COLUMN     "isLocked" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "AdmissionCampaign" ADD COLUMN     "requiresValidation" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "status" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "ClassTestExam" ADD COLUMN     "status" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "CommitteeMember" ADD COLUMN     "numericalOrder" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Exam" ADD COLUMN     "closeDate" TIMESTAMP(3),
ADD COLUMN     "isVisible" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "resultSheetName" TEXT;

-- AlterTable
ALTER TABLE "ExamSubject" ADD COLUMN     "order" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "status" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "FeePackage" ADD COLUMN     "description" TEXT;

-- AlterTable
ALTER TABLE "FeeTransaction" ADD COLUMN     "rolledBack" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "rolledBackAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "MessageLog" ADD COLUMN     "category" TEXT,
ADD COLUMN     "deliveredAt" TIMESTAMP(3),
ADD COLUMN     "providerId" TEXT,
ADD COLUMN     "recipientName" TEXT,
ADD COLUMN     "studentId" TEXT;

-- AlterTable
ALTER TABLE "Student" ADD COLUMN     "generalTestimonialDate" TIMESTAMP(3),
ADD COLUMN     "generalTestimonialIssued" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "generalTestimonialMemo" TEXT;

-- AlterTable
ALTER TABLE "Subject" ALTER COLUMN "groups" DROP DEFAULT;

-- AlterTable
ALTER TABLE "TimeSchedule" ADD COLUMN     "lateCountTime" TEXT;

-- CreateTable
CREATE TABLE "TenantSetting" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeeClassSetting" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "classId" TEXT NOT NULL,
    "billingDay" INTEGER NOT NULL DEFAULT 1,
    "order" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeeClassSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdmissionCampaignSubject" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdmissionCampaignSubject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentGatewayTxn" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "refNo" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "invoiceNumber" TEXT,
    "applicantId" TEXT,
    "amount" DECIMAL(12,2) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'INITIATED',
    "txnId" TEXT,
    "txnDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentGatewayTxn_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TenantSetting_projectId_key_key" ON "TenantSetting"("projectId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "FeeClassSetting_classId_key" ON "FeeClassSetting"("classId");

-- CreateIndex
CREATE UNIQUE INDEX "FeeClassSetting_projectId_classId_key" ON "FeeClassSetting"("projectId", "classId");

-- CreateIndex
CREATE UNIQUE INDEX "AdmissionCampaignSubject_projectId_campaignId_subjectId_key" ON "AdmissionCampaignSubject"("projectId", "campaignId", "subjectId");

-- CreateIndex
CREATE INDEX "PaymentGatewayTxn_projectId_status_idx" ON "PaymentGatewayTxn"("projectId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentGatewayTxn_projectId_provider_refNo_key" ON "PaymentGatewayTxn"("projectId", "provider", "refNo");

-- AddForeignKey
ALTER TABLE "TenantSetting" ADD CONSTRAINT "TenantSetting_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeeClassSetting" ADD CONSTRAINT "FeeClassSetting_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeeClassSetting" ADD CONSTRAINT "FeeClassSetting_classId_fkey" FOREIGN KEY ("classId") REFERENCES "Class"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdmissionCampaignSubject" ADD CONSTRAINT "AdmissionCampaignSubject_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdmissionCampaignSubject" ADD CONSTRAINT "AdmissionCampaignSubject_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "AdmissionCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdmissionCampaignSubject" ADD CONSTRAINT "AdmissionCampaignSubject_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentGatewayTxn" ADD CONSTRAINT "PaymentGatewayTxn_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

