import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  EmptyRow,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
} from "@/components/ui/table";
import { RecordForm } from "@/components/forms/record-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { saveFeeClassSetting } from "@/server/actions/fees-bulk";

export const metadata = { title: "Billing settings" };

export default async function FeeSettingsPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const { project: slug } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const [classes, settings] = await Promise.all([
    prisma.class.findMany({
      where: { projectId: project.id, deletedAt: null },
      orderBy: { numericalOrder: "asc" },
      select: { id: true, name: true },
    }),
    prisma.feeClassSetting.findMany({
      where: { projectId: project.id },
      include: { class: { select: { name: true } } },
    }),
  ]);
  const dayOf = new Map(settings.map((row) => [row.classId, row.billingDay]));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Billing settings"
        description="The day of the month a class is billed; a bill's date follows it."
      />

      <Card>
        <CardHeader>
          <CardTitle>Billing day</CardTitle>
          <p className="text-sm text-muted-foreground">
            Between 1 and 28 so every month has the day. A class without a
            setting bills on the first.
          </p>
        </CardHeader>
        <CardContent>
          <RecordForm
            action={saveFeeClassSetting}
            submitLabel="Save billing day"
            fields={[
              {
                name: "classId",
                label: "Class",
                type: "select",
                required: true,
                options: classes.map((cls) => ({ value: cls.id, label: cls.name })),
              },
              {
                name: "billingDay",
                label: "Day of the month",
                type: "number",
                min: 1,
                max: 28,
                required: true,
                defaultValue: 1,
              },
            ]}
          />
        </CardContent>
      </Card>

      <Table>
        <THead>
          <TR>
            <TH>Class</TH>
            <TH>Billing day</TH>
          </TR>
        </THead>
        <TBody>
          {classes.length === 0 ? (
            <EmptyRow colSpan={2} message="No classes yet." />
          ) : (
            classes.map((cls) => (
              <TR key={cls.id}>
                <TD className="font-medium">{cls.name}</TD>
                <TD>{dayOf.get(cls.id) ?? 1}</TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>
    </div>
  );
}
