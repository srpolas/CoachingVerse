import type { NavGroup } from "@/components/layout/app-shell";
import { can, type PermissionMap } from "@/lib/permissions";

/**
 * Tenant sidebar. Each group is hidden when the role has no view permission
 * for any of its modules.
 */
export function buildTenantNav(permissions: PermissionMap): NavGroup[] {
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
          ? [{ href: "/results", label: "Results", icon: "reports" }]
          : []),
        ...(can(permissions, "ExamRoutines", "view")
          ? [{ href: "/routines", label: "Routines", icon: "file" }]
          : []),
        ...(can(permissions, "AdmitCards", "view")
          ? [{ href: "/admit-cards", label: "Admit cards", icon: "file" }]
          : []),
        ...(can(permissions, "ClassTestExams", "view")
          ? [{ href: "/class-tests", label: "Class tests", icon: "exams" }]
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
      ],
    },
    {
      label: "Fees",
      moduleKey: "PayPanel",
      items: [
        ...(can(permissions, "PayPanel", "view")
          ? [
              { href: "/fees/items", label: "Fee items", icon: "money" },
              { href: "/fees/packages", label: "Fee packages", icon: "fees" },
              { href: "/fees/accounts", label: "Student accounts", icon: "users" },
              { href: "/fees/bills", label: "Bills", icon: "invoices" },
              { href: "/fees/payments", label: "Payments", icon: "payments" },
            ]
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
          ? [{ href: "/settings", label: "Settings", icon: "settings" }]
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
