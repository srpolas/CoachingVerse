import { prisma } from "./db";

export type QuotaKind = "students" | "teachers";

export class SubscriptionInactiveError extends Error {
  constructor(message = "This project's subscription is not active.") {
    super(message);
    this.name = "SubscriptionInactiveError";
  }
}

export class QuotaExceededError extends Error {
  kind: QuotaKind;
  limit: number;
  used: number;
  constructor(kind: QuotaKind, limit: number, used: number) {
    const label = kind === "students" ? "student" : "teacher";
    super(
      `The ${label} quota has been reached (${used}/${limit}). Request a quota increase to add more.`,
    );
    this.name = "QuotaExceededError";
    this.kind = kind;
    this.limit = limit;
    this.used = used;
  }
}

export async function getActiveSubscription(projectId: string) {
  return prisma.subscription.findFirst({
    where: { projectId, status: "ACTIVE" },
    orderBy: { createdAt: "desc" },
    include: { package: true },
  });
}

export async function getQuotaUsage(projectId: string) {
  const [students, teachers, subscription] = await Promise.all([
    prisma.student.count({
      where: { projectId, status: "ACTIVE", deletedAt: null },
    }),
    prisma.teacher.count({
      where: { projectId, status: true, deletedAt: null },
    }),
    getActiveSubscription(projectId),
  ]);
  return {
    students,
    teachers,
    studentQuota: subscription?.studentQuota ?? 0,
    teacherQuota: subscription?.teacherQuota ?? 0,
  };
}

export async function assertSubscriptionActive(projectId: string) {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { status: true, trialEndsAt: true, name: true },
  });
  if (!project) throw new SubscriptionInactiveError("Project not found.");
  if (project.status === "SUSPENDED" || project.status === "ARCHIVED") {
    throw new SubscriptionInactiveError(
      `${project.name} is currently ${project.status.toLowerCase()}. Contact the platform administrator.`,
    );
  }
  const subscription = await getActiveSubscription(projectId);
  if (!subscription) {
    throw new SubscriptionInactiveError(
      "No active subscription is configured for this project.",
    );
  }
  return subscription;
}

export async function assertQuota(projectId: string, kind: QuotaKind) {
  const subscription = await assertSubscriptionActive(projectId);
  const [used, limit] = await Promise.all([
    kind === "students"
      ? prisma.student.count({
          where: { projectId, status: "ACTIVE", deletedAt: null },
        })
      : prisma.teacher.count({
          where: { projectId, status: true, deletedAt: null },
        }),
    kind === "students"
      ? Promise.resolve(subscription.studentQuota)
      : Promise.resolve(subscription.teacherQuota),
  ]);

  if (used >= limit) throw new QuotaExceededError(kind, limit, used);
  return { used, limit };
}
