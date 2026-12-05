-- AlterTable: Student — full profile fields
ALTER TABLE "Student" ADD COLUMN     "nickName" TEXT,
                        ADD COLUMN     "fatherNameBangla" TEXT,
                        ADD COLUMN     "fatherNid" TEXT,
                        ADD COLUMN     "fatherOccupation" TEXT,
                        ADD COLUMN     "fatherMobile" TEXT,
                        ADD COLUMN     "motherNameBangla" TEXT,
                        ADD COLUMN     "motherNid" TEXT,
                        ADD COLUMN     "motherOccupation" TEXT,
                        ADD COLUMN     "motherMobile" TEXT,
                        ADD COLUMN     "familyYearlyIncome" DECIMAL(12,2),
                        ADD COLUMN     "email" TEXT,
                        ADD COLUMN     "previousInstituteName" TEXT,
                        ADD COLUMN     "classRegistrationNumber" TEXT,
                        ADD COLUMN     "boardRegistration" TEXT,
                        ADD COLUMN     "boardRoll" TEXT,
                        ADD COLUMN     "presentVillage" TEXT,
                        ADD COLUMN     "presentDistrict" TEXT,
                        ADD COLUMN     "presentThana" TEXT,
                        ADD COLUMN     "presentPostOffice" TEXT,
                        ADD COLUMN     "presentHoldingNumber" TEXT,
                        ADD COLUMN     "permanentVillage" TEXT,
                        ADD COLUMN     "permanentDistrict" TEXT,
                        ADD COLUMN     "permanentThana" TEXT,
                        ADD COLUMN     "permanentPostOffice" TEXT,
                        ADD COLUMN     "permanentHoldingNumber" TEXT,
                        ADD COLUMN     "publicExamName" TEXT,
                        ADD COLUMN     "publicExamGroup" TEXT,
                        ADD COLUMN     "publicExamRoll" TEXT,
                        ADD COLUMN     "publicExamRegistration" TEXT,
                        ADD COLUMN     "publicExamSession" TEXT,
                        ADD COLUMN     "publicExamPassingYear" TEXT,
                        ADD COLUMN     "publicExamGpa" TEXT,
                        ADD COLUMN     "publicExamGrade" TEXT;

-- Data migration: public exam details were previously stored as JSON on the
-- testimonial page; move them into the new columns before dropping the JSON.
UPDATE "Student" SET
    "publicExamName" = "publicExamJson"->>'name',
    "publicExamGroup" = "publicExamJson"->>'group',
    "publicExamRoll" = "publicExamJson"->>'roll',
    "publicExamRegistration" = "publicExamJson"->>'regNo',
    "publicExamSession" = "publicExamJson"->>'session',
    "publicExamPassingYear" = "publicExamJson"->>'year',
    "publicExamGpa" = "publicExamJson"->>'gpa'
WHERE "publicExamJson" IS NOT NULL;

ALTER TABLE "Student" DROP COLUMN "publicExamJson";

-- AlterTable: Teacher
ALTER TABLE "Teacher" ADD COLUMN     "fatherName" TEXT,
                      ADD COLUMN     "motherName" TEXT,
                      ADD COLUMN     "gender" "Gender",
                      ADD COLUMN     "dob" TIMESTAMP(3),
                      ADD COLUMN     "department" TEXT,
                      ADD COLUMN     "nid" TEXT,
                      ADD COLUMN     "religion" "Religion",
                      ADD COLUMN     "bloodGroup" "BloodGroup",
                      ADD COLUMN     "presentVillage" TEXT,
                      ADD COLUMN     "presentDistrict" TEXT,
                      ADD COLUMN     "presentThana" TEXT,
                      ADD COLUMN     "permanentVillage" TEXT,
                      ADD COLUMN     "permanentDistrict" TEXT,
                      ADD COLUMN     "permanentThana" TEXT;

-- AlterTable: Staff
ALTER TABLE "Staff" ADD COLUMN     "nameBangla" TEXT,
                    ADD COLUMN     "fatherName" TEXT,
                    ADD COLUMN     "motherName" TEXT,
                    ADD COLUMN     "gender" "Gender",
                    ADD COLUMN     "dob" TIMESTAMP(3),
                    ADD COLUMN     "previousInstituteName" TEXT,
                    ADD COLUMN     "punchCode" TEXT,
                    ADD COLUMN     "nid" TEXT,
                    ADD COLUMN     "religion" "Religion",
                    ADD COLUMN     "bloodGroup" "BloodGroup",
                    ADD COLUMN     "presentVillage" TEXT,
                    ADD COLUMN     "presentDistrict" TEXT,
                    ADD COLUMN     "presentThana" TEXT,
                    ADD COLUMN     "permanentVillage" TEXT,
                    ADD COLUMN     "permanentDistrict" TEXT,
                    ADD COLUMN     "permanentThana" TEXT;
