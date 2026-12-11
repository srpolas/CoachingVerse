import type { TenantRole } from "@prisma/client";

export type PermissionAction = "view" | "add" | "edit" | "delete";

export type ModulePermission = {
  view: boolean;
  add: boolean;
  edit: boolean;
  delete: boolean;
};

export type PermissionMap = Record<string, ModulePermission>;

/** Permission module keys, grouped by functional area. */
export const MODULES = [
  { key: "Students", label: "Students", group: "Academic" },
  { key: "Teachers", label: "Teachers", group: "Academic" },
  { key: "Staffs", label: "Staffs", group: "Academic" },
  { key: "Committee", label: "Committee Members", group: "Academic" },
  { key: "Classes", label: "Classes", group: "Academic" },
  { key: "Subjects", label: "Subjects", group: "Academic" },
  { key: "Exams", label: "Main Exams", group: "Main Exam" },
  { key: "Marks", label: "Main Exam Marks", group: "Main Exam" },
  { key: "AdmitCards", label: "Admit Cards", group: "Main Exam" },
  { key: "ExamRoutines", label: "Exam Routines", group: "Main Exam" },
  { key: "ModelTestExams", label: "Model Tests", group: "Model Test" },
  { key: "ModelTestReports", label: "Model Test Reports", group: "Model Test" },
  { key: "ClassTestExams", label: "Class Tests", group: "Class Test" },
  { key: "ClassTestMarks", label: "Class Test Marks", group: "Class Test" },
  { key: "ClassTestTokens", label: "Class Test Seat Tokens", group: "Class Test" },
  { key: "ExamReports", label: "Main Exam Reports", group: "Reports" },
  { key: "ClassTestReports", label: "Class Test Reports", group: "Reports" },
  { key: "GeneralReports", label: "General Reports", group: "Reports" },
  { key: "Attendance", label: "Attendance", group: "Activity & Attendance" },
  { key: "Leaves", label: "Leave Management", group: "Activity & Attendance" },
  { key: "Library", label: "Library", group: "Library" },
  { key: "Messaging", label: "Messaging", group: "Communications" },
  { key: "Admissions", label: "Admissions", group: "Admissions" },
  { key: "PayPanel", label: "Fees & Billing", group: "Accounts & Fees" },
  { key: "IdCards", label: "ID Cards", group: "Printing Services" },
  { key: "Testimonials", label: "Testimonials & TC", group: "Printing Services" },
  { key: "Dashboard", label: "Dashboard", group: "System" },
  { key: "Settings", label: "Settings", group: "System" },
  { key: "UserManagement", label: "Users & Access", group: "System" },
] as const;

export const MODULE_KEYS = MODULES.map((m) => m.key);

const FULL: ModulePermission = { view: true, add: true, edit: true, delete: true };
const VIEW: ModulePermission = { view: true, add: false, edit: false, delete: false };
const NONE: ModulePermission = { view: false, add: false, edit: false, delete: false };
const EDIT: ModulePermission = { view: true, add: true, edit: true, delete: false };

function make(
  entries: Record<string, Partial<ModulePermission>>,
): PermissionMap {
  const out: PermissionMap = {};
  // Least privilege: anything a role is not explicitly granted stays hidden.
  for (const key of MODULE_KEYS) out[key] = { ...NONE, ...(entries[key] ?? {}) };
  return out;
}

const ALL_FULL = Object.fromEntries(MODULE_KEYS.map((k) => [k, FULL]));

/** Default CRUD permission matrix per role. */
export function defaultPermissions(role: TenantRole): PermissionMap {
  switch (role) {
    case "ADMIN":
      return make(ALL_FULL);
    case "PRINCIPAL": {
      const entries: Record<string, Partial<ModulePermission>> = {
        ...ALL_FULL,
        Settings: NONE,
        UserManagement: { view: true, add: false, edit: false, delete: false },
      };
      return make(entries);
    }
    case "OFFICE_CLERK": {
      const editable = [
        "Dashboard",
        "Students",
        "Staffs",
        "Classes",
        "Attendance",
        "Leaves",
        "Messaging",
        "Admissions",
        "PayPanel",
        "IdCards",
        "Testimonials",
        "GeneralReports",
        "AdmitCards",
      ];
      const entries = Object.fromEntries(editable.map((k) => [k, EDIT]));
      entries.Leaves = { view: true, add: true, edit: true, delete: true };
      return make(entries);
    }
    case "LIBRARIAN": {
      return make({
        Dashboard: FULL,
        Library: FULL,
        Students: VIEW,
        Teachers: VIEW,
      });
    }
    case "TEACHER": {
      return make({
        Dashboard: VIEW,
        Students: VIEW,
        Subjects: VIEW,
        Exams: VIEW,
        Marks: EDIT,
        ClassTestExams: EDIT,
        ClassTestMarks: EDIT,
        ExamReports: VIEW,
        ExamRoutines: VIEW,
        AdmitCards: VIEW,
        Attendance: EDIT,
        Leaves: EDIT,
        Library: VIEW,
      });
    }
    case "EXAM_COMMITTEE": {
      const entries: Record<string, Partial<ModulePermission>> = {};
      for (const key of [
        "Exams",
        "Marks",
        "AdmitCards",
        "ExamRoutines",
        "ClassTestExams",
        "ClassTestMarks",
        "ClassTestTokens",
        "ModelTestExams",
      ]) {
        entries[key] = EDIT;
      }
      for (const key of [
        "Dashboard",
        "ExamReports",
        "ClassTestReports",
        "ModelTestReports",
        "GeneralReports",
      ]) {
        entries[key] = VIEW;
      }
      return make(entries);
    }
    case "STUDENT":
      return make({});
    default:
      return make({});
  }
}

export function can(
  permissions: PermissionMap,
  moduleKey: string,
  action: PermissionAction,
): boolean {
  const perm = permissions[moduleKey];
  if (!perm) return false;
  switch (action) {
    case "view":
      return perm.view;
    case "add":
      return perm.add && perm.view;
    case "edit":
      return perm.edit && perm.view;
    case "delete":
      return perm.delete && perm.view;
  }
}

/** Maps a route segment to its permission module key. */
export const ROUTE_MODULE_MAP: Array<{ prefix: string; moduleKey: string }> = [
  { prefix: "/students", moduleKey: "Students" },
  { prefix: "/teachers", moduleKey: "Teachers" },
  { prefix: "/staff", moduleKey: "Staffs" },
  { prefix: "/committee", moduleKey: "Committee" },
  { prefix: "/classes", moduleKey: "Classes" },
  { prefix: "/houses", moduleKey: "Classes" },
  { prefix: "/subjects", moduleKey: "Subjects" },
  { prefix: "/subject-assignments", moduleKey: "Subjects" },
  { prefix: "/student-subjects", moduleKey: "Subjects" },
  { prefix: "/exams", moduleKey: "Exams" },
  { prefix: "/exam-sheets", moduleKey: "Exams" },
  { prefix: "/marks", moduleKey: "Marks" },
  { prefix: "/model-tests", moduleKey: "ModelTestExams" },
  { prefix: "/model-test-reports", moduleKey: "ModelTestReports" },
  { prefix: "/class-tests", moduleKey: "ClassTestExams" },
  { prefix: "/class-test-sheets", moduleKey: "ClassTestExams" },
  { prefix: "/class-test-tokens", moduleKey: "ClassTestTokens" },
  { prefix: "/results", moduleKey: "ExamReports" },
  { prefix: "/standings", moduleKey: "ExamReports" },
  { prefix: "/class-test-reports", moduleKey: "ClassTestReports" },
  { prefix: "/routines", moduleKey: "ExamRoutines" },
  { prefix: "/admit-cards", moduleKey: "AdmitCards" },
  { prefix: "/reports", moduleKey: "ExamReports" },
  { prefix: "/general-reports", moduleKey: "GeneralReports" },
  { prefix: "/testimonials", moduleKey: "Testimonials" },
  { prefix: "/id-cards", moduleKey: "IdCards" },
  { prefix: "/admissions", moduleKey: "Admissions" },
  { prefix: "/messaging", moduleKey: "Messaging" },
  { prefix: "/attendance", moduleKey: "Attendance" },
  { prefix: "/leaves", moduleKey: "Leaves" },
  { prefix: "/library", moduleKey: "Library" },
  { prefix: "/fees", moduleKey: "PayPanel" },
  { prefix: "/users", moduleKey: "UserManagement" },
  { prefix: "/permissions", moduleKey: "UserManagement" },
  { prefix: "/settings", moduleKey: "Settings" },
];

export function moduleForPath(pathname: string): string | null {
  const match = ROUTE_MODULE_MAP.find((m) => pathname === m.prefix || pathname.startsWith(`${m.prefix}/`));
  return match?.moduleKey ?? null;
}

export const TENANT_ROLES: TenantRole[] = [
  "ADMIN",
  "PRINCIPAL",
  "TEACHER",
  "STUDENT",
  "EXAM_COMMITTEE",
  "LIBRARIAN",
  "OFFICE_CLERK",
];

export function permissionRows(
  projectId: string,
  roles: TenantRole[] = TENANT_ROLES,
) {
  return roles.flatMap((role) => {
    const matrix = defaultPermissions(role);
    return MODULE_KEYS.map((moduleKey) => ({
      projectId,
      role,
      moduleKey,
      canView: matrix[moduleKey].view,
      canAdd: matrix[moduleKey].add,
      canEdit: matrix[moduleKey].edit,
      canDelete: matrix[moduleKey].delete,
    }));
  });
}
