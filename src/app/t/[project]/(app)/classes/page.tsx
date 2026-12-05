import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/ui/layout";
import { Button } from "@/components/ui/button";
import {
  EmptyRow,
  TBody,
  TD,
  TH,
  THead,
  TR,
  Table,
} from "@/components/ui/table";
import { ConfirmForm } from "@/components/forms/confirm-form";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { deleteClass } from "@/server/actions/academic";
import { notFound } from "next/navigation";

export const metadata = { title: "Classes" };

export default async function ClassesPage({
  params,
}: {
  params: Promise<{ project: string }>;
}) {
  const slug = (await params).project;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const classes = await prisma.class.findMany({
    where: { projectId: project.id, deletedAt: null },
    orderBy: [{ numericalOrder: "asc" }, { name: "asc" }],
    include: {
      _count: {
        select: {
          houses: { where: { deletedAt: null } },
          students: { where: { deletedAt: null } },
        },
      },
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Classes"
        description="Academic classes (or batches) offered by this project."
        actions={
          <Link href="/classes/new">
            <Button>
              <Plus className="h-4 w-4" /> Add class
            </Button>
          </Link>
        }
      />
      <Table>
        <THead>
          <TR>
            <TH>Class</TH>
            <TH>Order</TH>
            <TH>Sections</TH>
            <TH>Students</TH>
            <TH>Status</TH>
            <TH />
          </TR>
        </THead>
        <TBody>
          {classes.length === 0 ? (
            <EmptyRow colSpan={6} message="No classes yet." />
          ) : (
            classes.map((cls) => (
              <TR key={cls.id}>
                <TD className="font-medium">{cls.name}</TD>
                <TD>{cls.numericalOrder}</TD>
                <TD>{cls._count.houses}</TD>
                <TD>{cls._count.students}</TD>
                <TD>{cls.status ? "Active" : "Inactive"}</TD>
                <TD>
                  <div className="flex items-center justify-end gap-3">
                    <Link
                      href={`/classes/${cls.id}/edit`}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      Edit
                    </Link>
                    <ConfirmForm
                      action={deleteClass}
                      hidden={{ id: cls.id }}
                      confirmText={`Delete ${cls.name}? This also hides its sections and subjects.`}
                      variant="ghost"
                    >
                      Delete
                    </ConfirmForm>
                  </div>
                </TD>
              </TR>
            ))
          )}
        </TBody>
      </Table>
    </div>
  );
}
