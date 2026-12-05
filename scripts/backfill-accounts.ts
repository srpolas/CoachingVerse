/**
 * Creates portal accounts for existing students and teachers in every tenant.
 *
 *   npx tsx scripts/backfill-accounts.ts
 *
 * Username = ID code, initial password = guardian mobile (students) or mobile
 * (teachers). Safe to re-run: existing accounts are left untouched.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

async function main() {
  const envPath = path.join(process.cwd(), ".env");
  if (readFileSync(envPath, "utf8")) {
    for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
      const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
      if (match && !process.env[match[1]]) {
        process.env[match[1]] = match[2].trim().replace(/^["']|["']$/g, "");
      }
    }
  }

  const { prisma } = await import("../src/lib/db");
  const { backfillPortalAccounts } = await import("../src/lib/accounts");

  const projects = await prisma.project.findMany({
    select: { id: true, slug: true },
    orderBy: { createdAt: "asc" },
  });
  for (const project of projects) {
    const result = await backfillPortalAccounts(project.id);
    console.log(
      `${project.slug}: created ${result.created}, already had ${result.existing}` +
        (result.skipped.length
          ? `, skipped ${result.skipped.length} (${result.skipped.slice(0, 3).join("; ")})`
          : ""),
    );
  }
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
