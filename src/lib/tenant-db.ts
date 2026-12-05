import { prisma } from "./db";

/**
 * Tenant models that must always be scoped by projectId.
 * Keep this list in sync when new tenant tables are added.
 */
export const TENANT_MODELS = new Set<string>([
  "User",
  "RolePermission",
  "ProjectSetting",
  "AcademicYear",
  "AuditLog",
  "UserAccessLog",
  "Class",
  "House",
  "Subject",
  "SubjectMarkingOption",
  "SubjectAssignment",
  "SubjectTeacher",
  "Teacher",
  "Staff",
  "CommitteeMember",
  "Student",
  "StudentSubject",
  "StudentProfileUpdate",
  "LeaveApplication",
  "Exam",
  "ExamSubject",
  "ExamSubjectComponent",
  "ExamMark",
  "ExamMarkDetail",
  "ClassTestExam",
  "ClassTestMark",
  "ExamRoutine",
  "ExamStudent",
  "ExamToken",
  "AdmitCard",
  "Attendance",
  "TeacherAttendance",
  "StaffAttendance",
  "TimeSchedule",
  "FeeItem",
  "FeePackage",
  "FeePackageItem",
  "StudentFeeAccount",
  "FeeInvoice",
  "FeeInvoiceItem",
  "FeeTransaction",
  "FeeWaiver",
]);

/**
 * Defense-in-depth tenant scoping. List/aggregate queries get `projectId`
 * injected automatically; creates get it written automatically. Unique
 * lookups and updates are still performed with explicit projectId filters
 * in the server actions (a unique `where` cannot take extra fields).
 */
export function tenantDb(projectId: string) {
  return prisma.$extends({
    name: "tenant-scope",
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (!TENANT_MODELS.has(model)) return query(args);
          const next = (args ?? {}) as Record<string, unknown>;

          switch (operation) {
            case "findMany":
            case "findFirst":
            case "findFirstOrThrow":
            case "count":
            case "aggregate":
            case "groupBy":
            case "updateMany":
            case "deleteMany":
              next.where = { ...(next.where as object | undefined), projectId };
              break;
            case "create":
              next.data = { ...(next.data as object | undefined), projectId };
              break;
            case "createMany":
              next.data = Array.isArray(next.data)
                ? next.data.map((row) => ({ ...(row as object), projectId }))
                : { ...(next.data as object | undefined), projectId };
              break;
            default:
              break;
          }

          return query(next);
        },
      },
    },
  });
}

export type TenantClient = ReturnType<typeof tenantDb>;
