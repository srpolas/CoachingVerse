-- CreateEnum
CREATE TYPE "ClassType" AS ENUM ('NOT_ASSIGN', 'INDIVIDUAL', 'COMMON');

-- AlterTable: Class
ALTER TABLE "Class" ADD COLUMN     "classType" "ClassType" NOT NULL DEFAULT 'NOT_ASSIGN',
                    ADD COLUMN     "autoAttendance" BOOLEAN NOT NULL DEFAULT false,
                    ADD COLUMN     "idCardFileName" TEXT;

-- AlterTable: House
ALTER TABLE "House" ADD COLUMN     "nickName" TEXT;

-- AlterTable: Subject
ALTER TABLE "Subject" ADD COLUMN     "numericalOrder" INTEGER NOT NULL DEFAULT 0,
                      ADD COLUMN     "groups" "GroupType"[] DEFAULT ARRAY[]::"GroupType"[];

-- Every existing subject applies to the single group it already carried.
UPDATE "Subject" SET "groups" = ARRAY["group"];

-- AlterTable: SubjectMarkingOption
ALTER TABLE "SubjectMarkingOption" ADD COLUMN     "status" BOOLEAN NOT NULL DEFAULT true;
