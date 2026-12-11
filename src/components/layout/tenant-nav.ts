import type { NavGroup } from "@/components/layout/app-shell";
import type { TenantRole } from "@prisma/client";
import { can, type PermissionMap } from "@/lib/permissions";

/**
 * Tenant sidebar. Back-office groups are hidden when the role has no view
 * permission for the module; students and teachers get a self-service portal
 * instead of the administration menu.
 */
export function buildTenantNav(
  permissions: PermissionMap,
  role?: TenantRole,
): NavGroup[] {
  if (role === "STUDENT") {
    return [
      {
        label: "My portal",
        items: [
          { href: "/my", label: "Dashboard", icon: "dashboard" },
          { href: "/my/attendance", label: "Attendance", icon: "attendance" },
          { href: "/my/results", label: "Results", icon: "reports" },
          { href: "/my/admit-card", label: "Admit card", icon: "file" },
          { href: "/my/leaves", label: "Leaves", icon: "file" },
          { href: "/my/library", label: "Library", icon: "library" },
          { href: "/my/profile", label: "Profile", icon: "userCog" },
        ],
      },
    ];
  }

  if (role === "TEACHER") {
    return [
      {
        label: "My portal",
        items: [
          { href: "/my", label: "Dashboard", icon: "dashboard" },
          { href: "/my/marks", label: "Mark entry", icon: "exams" },
          { href: "/my/class-tests", label: "Class tests", icon: "exams" },
          { href: "/my/attendance", label: "Attendance", icon: "attendance" },
          { href: "/my/students", label: "My students", icon: "students" },
          { href: "/my/leaves", label: "Leaves", icon: "file" },
          { href: "/my/library", label: "Library", icon: "library" },
          { href: "/my/profile", label: "Profile", icon: "userCog" },
        ],
      },
    ];
  }

  const groups: Array<NavGroup & { moduleKey?: string }> = [
    {
      label: "Overview",
      items: [{ href: "/", label: "Dashboard", icon: "dashboard" }],
    },
    {
      label: "Academic",
      moduleKey: "Students",
      items: [
        { href: "/students", label: "Students", icon: "students" },
        ...(can(permissions, "Teachers", "view")
          ? [{ href: "/teachers", label: "Teachers", icon: "teachers" }]
          : []),
        ...(can(permissions, "Staffs", "view")
          ? [{ href: "/staff", label: "Staffs", icon: "users" }]
          : []),
        ...(can(permissions, "Committee", "view")
          ? [{ href: "/committee", label: "Committee", icon: "users" }]
          : []),
        ...(can(permissions, "Classes", "view")
          ? [
              { href: "/classes", label: "Classes", icon: "classes" },
              { href: "/houses", label: "Sections", icon: "classes" },
            ]
          : []),
        ...(can(permissions, "Subjects", "view")
          ? [
              { href: "/subjects", label: "Subjects", icon: "subjects" },
              {
                href: "/subject-assignments",
                label: "Subject assignments",
                icon: "subjects",
              },
              {
                href: "/student-subjects",
                label: "Student subjects",
                icon: "subjects",
              },
            ]
          : []),
      ],
    },
    {
      label: "Examinations",
      moduleKey: "Exams",
      items: [
        ...(can(permissions, "Exams", "view")
          ? [{ href: "/exams", label: "Exams", icon: "exams" }]
          : []),
        ...(can(permissions, "Marks", "view")
          ? [{ href: "/marks", label: "Mark entry", icon: "file" }]
          : []),
        ...(can(permissions, "ExamReports", "view")
          ? [
              { href: "/results", label: "Tabulation sheet", icon: "reports" },
              { href: "/standings", label: "Standings", icon: "reports" },
              { href: "/reports", label: "Exam reports", icon: "reports" },
            ]
          : []),
        ...(can(permissions, "Exams", "view")
          ? [{ href: "/exam-sheets", label: "Exam sheets", icon: "file" }]
          : []),
        ...(can(permissions, "ExamRoutines", "view")
          ? [{ href: "/routines", label: "Routines", icon: "file" }]
          : []),
        ...(can(permissions, "AdmitCards", "view")
          ? [
              { href: "/admit-cards", label: "Admit cards", icon: "file" },
              {
                href: "/admit-cards/tokens",
                label: "Seat tokens",
                icon: "file",
              },
            ]
          : []),
        ...(can(permissions, "ClassTestExams", "view")
          ? [
              { href: "/class-tests", label: "Class tests", icon: "exams" },
              {
                href: "/class-tests/routines",
                label: "Class test routine",
                icon: "file",
              },
            ]
          : []),
        ...(can(permissions, "ClassTestReports", "view")
          ? [{ href: "/class-test-reports", label: "Class test reports", icon: "reports" }]
          : []),
        ...(can(permissions, "ModelTestExams", "view")
          ? [{ href: "/model-tests", label: "Model tests", icon: "exams" }]
          : []),
      ],
    },
    {
      label: "Attendance",
      moduleKey: "Attendance",
      items: [
        ...(can(permissions, "Attendance", "view")
          ? [{ href: "/attendance", label: "Attendance", icon: "attendance" }]
          : []),
        ...(can(permissions, "Leaves", "view")
          ? [{ href: "/leaves", label: "Leaves", icon: "file" }]
          : []),
      ],
    },
    {
      label: "Fees",
      moduleKey: "PayPanel",
      items: [
        ...(can(permissions, "PayPanel", "view")
          ? [
              { href: "/fees", label: "Fee dashboard", icon: "dashboard" },
              { href: "/fees/items", label: "Fee items", icon: "money" },
              { href: "/fees/packages", label: "Fee packages", icon: "fees" },
              { href: "/fees/accounts", label: "Student accounts", icon: "users" },
              { href: "/fees/bills", label: "Bills", icon: "invoices" },
              { href: "/fees/payments", label: "Payments", icon: "payments" },
              { href: "/fees/gateways", label: "Online payments", icon: "payments" },
              { href: "/fees/settings", label: "Billing settings", icon: "settings" },
            ]
          : []),
      ],
    },
    {
      label: "Library",
      moduleKey: "Library",
      items: [
        ...(can(permissions, "Library", "view")
          ? [
              { href: "/library", label: "Books", icon: "library" },
              { href: "/library/issues", label: "Issue / return", icon: "file" },
            ]
          : []),
      ],
    },
    {
      label: "Admissions",
      moduleKey: "Admissions",
      items: [
        ...(can(permissions, "Admissions", "view")
          ? [{ href: "/admissions", label: "Admissions", icon: "file" }]
          : []),
      ],
    },
    {
      label: "Services",
      items: [
        ...(can(permissions, "Messaging", "view")
          ? [{ href: "/messaging", label: "Messaging", icon: "file" }]
          : []),
        ...(can(permissions, "GeneralReports", "view")
          ? [{ href: "/general-reports", label: "General reports", icon: "reports" }]
          : []),
        ...(can(permissions, "IdCards", "view")
          ? [{ href: "/id-cards", label: "ID cards", icon: "file" }]
          : []),
        ...(can(permissions, "Testimonials", "view")
          ? [{ href: "/testimonials", label: "Testimonials & TC", icon: "file" }]
          : []),
      ],
    },
    {
      label: "System",
      moduleKey: "UserManagement",
      items: [
        ...(can(permissions, "UserManagement", "view")
          ? [
              { href: "/users", label: "Users", icon: "userCog" },
              { href: "/permissions", label: "Permissions", icon: "shield" },
            ]
          : []),
        ...(can(permissions, "Settings", "view")
          ? [
              { href: "/settings", label: "Settings", icon: "settings" },
              {
                href: "/settings/access-logs",
                label: "Access logs",
                icon: "audit",
              },
              {
                href: "/settings/deleted",
                label: "Deleted data",
                icon: "audit",
              },
            ]
          : []),
      ],
    },
  ];

  return groups
    .map(({ moduleKey, ...group }) => {
      if (group.items.length === 0) return null;
      if (moduleKey && !can(permissions, moduleKey, "view")) return null;
      return group;
    })
    .filter((group): group is NavGroup => group !== null);
}
