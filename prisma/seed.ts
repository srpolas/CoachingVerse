import { Prisma, PrismaClient } from "@prisma/client";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { defaultPermissions, MODULE_KEYS } from "../src/lib/permissions";
import { calculateSubscriptionInvoice } from "../src/lib/invoices";

const prisma = new PrismaClient();

const monthStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
const addMonths = (d: Date, n: number) => {
  const next = new Date(d);
  next.setMonth(next.getMonth() + n);
  return next;
};

async function seedPermissions(projectId: string) {
  const roles = [
    "ADMIN",
    "PRINCIPAL",
    "TEACHER",
    "STUDENT",
    "EXAM_COMMITTEE",
    "LIBRARIAN",
    "OFFICE_CLERK",
  ] as const;
  const rows = roles.flatMap((role) => {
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
  await prisma.rolePermission.createMany({ data: rows, skipDuplicates: true });
}

async function seedTenant(projectId: string, adminEmail: string) {
  const passwordHash = await bcrypt.hash("Admin@12345", 12);
  await prisma.user.upsert({
    where: { projectId_email: { projectId, email: adminEmail } },
    update: {},
    create: {
      projectId,
      email: adminEmail,
      passwordHash,
      name: "Demo Admin",
      role: "ADMIN",
    },
  });
  await seedPermissions(projectId);

  const classDefs = [
    { name: "Class 6", order: 1 },
    { name: "Class 7", order: 2 },
    { name: "Class 8", order: 3 },
  ];
  const classRecords: Array<{ id: string; name: string; houses: Array<{ id: string }> }> = [];

  for (const def of classDefs) {
    const cls = await prisma.class.upsert({
      where: { projectId_name: { projectId, name: def.name } },
      update: {},
      create: { projectId, name: def.name, numericalOrder: def.order },
    });
    const houses = [];
    for (const section of ["A", "B"]) {
      const house = await prisma.house.upsert({
        where: { projectId_code: { projectId, code: `${def.name.replace(" ", "")}-${section}` } },
        update: {},
        create: {
          projectId,
          classId: cls.id,
          code: `${def.name.replace(" ", "")}-${section}`,
          name: `Section ${section}`,
          order: section === "A" ? 1 : 2,
        },
      });
      houses.push(house);
    }
    classRecords.push({ id: cls.id, name: cls.name, houses });

    for (const [index, subjectName] of [
      "Bangla",
      "English",
      "Mathematics",
      "Science",
      "Religion",
    ].entries()) {
      const subject = await prisma.subject.upsert({
        where: {
          projectId_classId_name: { projectId, classId: cls.id, name: subjectName },
        },
        update: {},
        create: {
          projectId,
          classId: cls.id,
          name: subjectName,
          code: `${def.name.replace(" ", "")}-${subjectName.slice(0, 3).toUpperCase()}`,
          numericalOrder: index + 1,
        },
      });
      for (const [order, component] of [
        { key: "CQ", label: "Creative Question", total: 70, pass: 23 },
        { key: "MCQ", label: "Multiple Choice", total: 30, pass: 10 },
      ].entries()) {
        await prisma.subjectMarkingOption.upsert({
          where: {
            projectId_subjectId_componentKey: {
              projectId,
              subjectId: subject.id,
              componentKey: component.key,
            },
          },
          update: {},
          create: {
            projectId,
            subjectId: subject.id,
            componentKey: component.key,
            label: component.label,
            totalMark: component.total,
            passMark: component.pass,
            convertTo: component.total,
            convertPass: component.pass,
            includeClassTest: component.key === "CQ",
            order,
          },
        });
      }
    }
  }

  const teacherNames = [
    "Rahim Uddin",
    "Karim Ahmed",
    "Fatema Begum",
    "Nusrat Jahan",
    "Shafiqul Islam",
    "Tanvir Hasan",
  ];
  for (const [i, name] of teacherNames.entries()) {
    await prisma.teacher.upsert({
      where: { projectId_code: { projectId, code: `T-${String(i + 1).padStart(3, "0")}` } },
      update: {},
      create: {
        projectId,
        code: `T-${String(i + 1).padStart(3, "0")}`,
        name,
        designation: i === 0 ? "Head Teacher" : "Assistant Teacher",
        mobile: `0171000000${i}`,
        numericalOrder: i + 1,
      },
    });
  }

  const studentCount = await prisma.student.count({ where: { projectId } });
  if (studentCount === 0) {
    const studentNames = [
      "Aarif Hossain",
      "Sumaiya Akter",
      "Nabil Rahman",
      "Mim Sultana",
      "Sakib Khan",
      "Riya Das",
      "Tanvir Alam",
      "Jannatul Ferdous",
      "Fahim Islam",
      "Priya Chowdhury",
      "Rakib Hasan",
      "Anika Tabassum",
      "Mehedi Hasan",
      "Sabrina Nahar",
      "Arif Mahmud",
      "Tasnim Rahman",
      "Shakil Ahmed",
      "Munia Islam",
      "Rifat Karim",
      "Nadia Sultana",
      "Sohan Ali",
      "Lamia Akter",
      "Imran Khan",
      "Sadia Islam",
      "Nayeem Uddin",
      "Farzana Yasmin",
      "Zahid Hasan",
      "Mitu Rani",
      "Asif Iqbal",
      "Tania Rahman",
    ];
    let studentIndex = 0;
    let codeSeq = 1000;
    for (const cls of classRecords) {
      const subjects = await prisma.subject.findMany({
        where: { projectId, classId: cls.id, deletedAt: null },
        select: { id: true },
      });
      for (let roll = 1; roll <= 10; roll += 1) {
        const name = studentNames[studentIndex % studentNames.length];
        const house = cls.houses[roll % 2];
        codeSeq += 1;
        await prisma.student.create({
          data: {
            projectId,
            code: `STD-2026-${codeSeq}`,
            roll,
            classId: cls.id,
            houseId: house.id,
            group: "COMMON",
            session: "2026",
            status: "ACTIVE",
            name,
            nameBangla: name,
            fatherName: "Md. Abdul Karim",
            motherName: "Mrs. Rahima Begum",
            guardianName: "Md. Abdul Karim",
            guardianMobile: `0181000${String(studentIndex).padStart(4, "0")}`,
            gender: roll % 2 === 0 ? "FEMALE" : "MALE",
            religion: "ISLAM",
            presentAddress: "Rajshahi, Bangladesh",
            permanentAddress: "Rajshahi, Bangladesh",
            subjects: {
              create: subjects.map((subject) => ({
                projectId,
                subjectId: subject.id,
                type: "MAJOR" as const,
              })),
            },
          },
        });
        studentIndex += 1;
      }
    }
  }

  const feeItemDefs = [
    { name: "Tuition Fee", amount: 1500 },
    { name: "Exam Fee", amount: 500 },
    { name: "Lab Fee", amount: 300 },
  ];
  const feeItems = [];
  for (const def of feeItemDefs) {
    const item = await prisma.feeItem.upsert({
      where: { projectId_name: { projectId, name: def.name } },
      update: {},
      create: { projectId, name: def.name, defaultAmount: def.amount },
    });
    feeItems.push(item);
  }
  const existingPackage = await prisma.feePackage.findFirst({
    where: { projectId, name: "Monthly Fee" },
  });
  const feePackage =
    existingPackage ??
    (await prisma.feePackage.create({
      data: {
        projectId,
        name: "Monthly Fee",
        amount: 2300,
        items: {
          create: feeItems.map((item, order) => ({
            projectId,
            feeItemId: item.id,
            amount: Number(item.defaultAmount),
            order,
          })),
        },
      },
    }));

  const students = await prisma.student.findMany({
    where: { projectId },
    select: { id: true },
  });
  for (const student of students) {
    await prisma.studentFeeAccount.upsert({
      where: { studentId: student.id },
      update: {},
      create: { projectId, studentId: student.id, packageId: feePackage.id },
    });
  }

  // Every seeded student and teacher gets a portal account
  // (username = code, initial password = guardian/own mobile).
  const { prisma: accountPrisma } = await import("../src/lib/db");
  const { backfillPortalAccounts } = await import("../src/lib/accounts");
  await backfillPortalAccounts(projectId);
  await accountPrisma.$disconnect();
}

async function seedPlatformInvoice(projectId: string, subscriptionId: string) {
  const existing = await prisma.invoice.findFirst({ where: { projectId } });
  if (existing) return;

  const subscription = await prisma.subscription.findUnique({
    where: { id: subscriptionId },
    include: { package: true },
  });
  if (!subscription) return;

  const calc = calculateSubscriptionInvoice(
    {
      basePrice: Number(subscription.package.basePrice),
      includedStudents: subscription.package.includedStudents,
      includedTeachers: subscription.package.includedTeachers,
      extraStudentPrice: Number(subscription.package.extraStudentPrice),
      extraTeacherPrice: Number(subscription.package.extraTeacherPrice),
    },
    {
      studentQuota: subscription.studentQuota,
      teacherQuota: subscription.teacherQuota,
    },
  );

  const now = new Date();
  const seq = await prisma.invoice.count();
  const invoice = await prisma.invoice.create({
    data: {
      number: `INV-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}-${String(seq + 1).padStart(4, "0")}`,
      projectId,
      subscriptionId,
      issueDate: now,
      dueDate: new Date(now.getTime() + 14 * 24 * 3600 * 1000),
      periodStart: subscription.currentPeriodStart,
      periodEnd: subscription.currentPeriodEnd,
      subtotal: calc.subtotal,
      discount: calc.discount,
      total: calc.total,
      amountPaid: 3000,
      status: "PARTIAL",
      items: {
        create: calc.items.map((item) => ({
          kind: item.kind,
          description: item.description,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          amount: item.amount,
        })),
      },
      payments: {
        create: {
          amount: 3000,
          method: "BANK",
          reference: "SEED-PARTIAL-001",
          notes: "Seeded partial payment",
        },
      },
    },
  });
  return invoice;
}

type PackageRow = Prisma.PackageGetPayload<Record<string, never>>;

/**
 * A demo project and a trial one, with data to look at. Both sign in with the
 * password printed in the README, so they are made outside production only —
 * or in production when SEED_DEMO=true is set on purpose.
 */
async function seedDemoProjects(starter: PackageRow, growth: PackageRow) {
  const demo = await prisma.project.upsert({
    where: { slug: "demo" },
    update: {},
    create: {
      name: "Demo Coaching Center",
      slug: "demo",
      status: "ACTIVE",
      notes: "Seeded demo tenant.",
    },
  });
  let demoSub = await prisma.subscription.findFirst({
    where: { projectId: demo.id, status: "ACTIVE" },
    orderBy: { createdAt: "desc" },
  });
  if (!demoSub) {
    const now = new Date();
    demoSub = await prisma.subscription.create({
      data: {
        projectId: demo.id,
        packageId: starter.id,
        status: "ACTIVE",
        studentQuota: 300,
        teacherQuota: 20,
        billingCycle: "MONTHLY",
        startDate: now,
        currentPeriodStart: monthStart(now),
        currentPeriodEnd: addMonths(monthStart(now), 1),
        priceSnapshot: {
          basePrice: Number(starter.basePrice),
          includedStudents: starter.includedStudents,
          includedTeachers: starter.includedTeachers,
          extraStudentPrice: Number(starter.extraStudentPrice),
          extraTeacherPrice: Number(starter.extraTeacherPrice),
        },
      },
    });
  }
  await prisma.projectSetting.upsert({
    where: { projectId: demo.id },
    update: {},
    create: {
      projectId: demo.id,
      orgName: "Demo Coaching Center",
      address: "Shaheb Bazar, Rajshahi",
      phone: "01700000000",
      email: "info@demo.local",
      principalName: "Prof. Demo Principal",
    },
  });
  await seedTenant(demo.id, "admin@demo.local");
  await seedPlatformInvoice(demo.id, demoSub.id);

  // A second, trial project so the SuperAdmin list has variety.
  const sunrise = await prisma.project.upsert({
    where: { slug: "sunrise" },
    update: {},
    create: {
      name: "Sunrise Academy",
      slug: "sunrise",
      status: "TRIAL",
      trialEndsAt: addMonths(new Date(), 1),
    },
  });
  let sunriseSub = await prisma.subscription.findFirst({
    where: { projectId: sunrise.id, status: "ACTIVE" },
  });
  if (!sunriseSub) {
    const now = new Date();
    sunriseSub = await prisma.subscription.create({
      data: {
        projectId: sunrise.id,
        packageId: growth.id,
        status: "ACTIVE",
        studentQuota: 150,
        teacherQuota: 10,
        billingCycle: "MONTHLY",
        startDate: now,
        currentPeriodStart: monthStart(now),
        currentPeriodEnd: addMonths(monthStart(now), 1),
        priceSnapshot: {
          basePrice: Number(growth.basePrice),
          includedStudents: growth.includedStudents,
          includedTeachers: growth.includedTeachers,
          extraStudentPrice: Number(growth.extraStudentPrice),
          extraTeacherPrice: Number(growth.extraTeacherPrice),
        },
      },
    });
  }
  const sunriseAdminHash = await bcrypt.hash("Admin@12345", 12);
  const sunriseAdmin = await prisma.user.upsert({
    where: { projectId_email: { projectId: sunrise.id, email: "admin@sunrise.local" } },
    update: {},
    create: {
      projectId: sunrise.id,
      email: "admin@sunrise.local",
      passwordHash: sunriseAdminHash,
      name: "Sunrise Admin",
      role: "ADMIN",
    },
  });
  await seedPermissions(sunrise.id);
  await prisma.projectSetting.upsert({
    where: { projectId: sunrise.id },
    update: {},
    create: {
      projectId: sunrise.id,
      orgName: "Sunrise Academy",
      address: "Dhaka, Bangladesh",
      email: "info@sunrise.local",
    },
  });
  void sunriseAdmin;

  const pendingRequest = await prisma.quotaRequest.findFirst({
    where: { projectId: demo.id, status: "PENDING" },
  });
  if (!pendingRequest) {
    await prisma.quotaRequest.create({
      data: {
        projectId: demo.id,
        type: "STUDENTS",
        currentLimit: 300,
        requestedLimit: 400,
        reason: "New session admission — we expect 90 additional students.",
      },
    });
  }
  return demoSub;
}

async function main() {
  console.log("Seeding CoachingVerse…");

  const isProduction = process.env.NODE_ENV === "production";
  const platformEmail = process.env.PLATFORM_SEED_EMAIL ?? "superadmin@coachingverse.local";
  // Outside production the development password from the README is used. A
  // production install must set its own; without one a random password is
  // made and shown once below.
  const generatedPassword = isProduction && !process.env.PLATFORM_SEED_PASSWORD;
  const platformPassword =
    process.env.PLATFORM_SEED_PASSWORD ??
    (generatedPassword ? randomBytes(15).toString("base64url") : "Admin@12345");
  const platformHash = await bcrypt.hash(platformPassword, 12);

  const platformAdmin = await prisma.platformAdmin.upsert({
    where: { email: platformEmail },
    update: {},
    create: {
      name: "Platform Super Admin",
      email: platformEmail,
      passwordHash: platformHash,
    },
  });

  const starter = await prisma.package.upsert({
    where: { name: "Starter" },
    update: {},
    create: {
      name: "Starter",
      description: "For small schools and coaching centers getting started.",
      billingCycle: "MONTHLY",
      basePrice: 4999,
      includedStudents: 200,
      includedTeachers: 15,
      extraStudentPrice: 15,
      extraTeacherPrice: 150,
      sortOrder: 1,
    },
  });
  const growth = await prisma.package.upsert({
    where: { name: "Growth" },
    update: {},
    create: {
      name: "Growth",
      description: "For growing institutions that need more seats.",
      billingCycle: "MONTHLY",
      basePrice: 11999,
      includedStudents: 800,
      includedTeachers: 40,
      extraStudentPrice: 10,
      extraTeacherPrice: 120,
      sortOrder: 2,
    },
  });

  const demoSub =
    isProduction && process.env.SEED_DEMO !== "true"
      ? null
      : await seedDemoProjects(starter, growth);

  await prisma.platformAuditLog.create({
    data: {
      actor: { connect: { id: platformAdmin.id } },
      action: "SEED",
      entity: "Platform",
      meta: { message: "Initial seed completed" },
    },
  });

  console.log("Seed complete.");
  console.log(`  SuperAdmin: ${platformEmail}`);
  // A password given by the environment is never written to the log.
  if (generatedPassword) {
    console.log(`  SuperAdmin password (shown once — keep it): ${platformPassword}`);
  }
  if (demoSub) {
    console.log("  Demo tenant: admin@demo.local / Admin@12345");
    console.log("  Trial tenant: admin@sunrise.local / Admin@12345");
    console.log(`  Demo subscription: ${demoSub.id} (${starter.name})`);
  } else {
    console.log("  Demo and trial projects were not created (production). Set SEED_DEMO=true to add them.");
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
