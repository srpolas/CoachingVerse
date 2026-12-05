import { readFileSync } from "node:fs";
import path from "node:path";

async function main() {
  const env = readFileSync(path.join(process.cwd(), ".env"), "utf8");
  for (const line of env.split(/\r?\n/)) {
    const match = line.match(/^([A-Za-z_]\w*)=(.*)$/);
    if (match && !process.env[match[1]]) {
      process.env[match[1]] = match[2].trim().replace(/^["']|["']$/g, "");
    }
  }
  const { PrismaClient } = await import("@prisma/client");
  const bcrypt = (await import("bcryptjs")).default;
  const prisma = new PrismaClient();
  const demo = await prisma.project.findUnique({
    where: { slug: "demo" },
    select: { id: true },
  });
  if (!demo) throw new Error("demo project not found");

  const students = await prisma.student.findMany({
    where: { projectId: demo.id, deletedAt: null, status: "ACTIVE" },
    take: 3,
    select: { code: true, guardianMobile: true, studentMobile: true },
  });
  for (const student of students) {
    const user = await prisma.user.findFirst({
      where: { projectId: demo.id, email: student.code.toLowerCase() },
    });
    const password = student.guardianMobile ?? student.studentMobile ?? "";
    const ok = user ? await bcrypt.compare(password, user.passwordHash) : false;
    console.log(
      `student ${student.code}: user=${user?.email ?? "MISSING"} role=${user?.role ?? "-"} login_ok=${ok}`,
    );
  }

  const teachers = await prisma.teacher.findMany({
    where: { projectId: demo.id },
    take: 2,
    select: { code: true, mobile: true },
  });
  for (const teacher of teachers) {
    const user = await prisma.user.findFirst({
      where: { projectId: demo.id, email: teacher.code.toLowerCase() },
    });
    const ok = user ? await bcrypt.compare(teacher.mobile ?? "", user.passwordHash) : false;
    console.log(
      `teacher ${teacher.code}: user=${user?.email ?? "MISSING"} role=${user?.role ?? "-"} login_ok=${ok}`,
    );
  }
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
