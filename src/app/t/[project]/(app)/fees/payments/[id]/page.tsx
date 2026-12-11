import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/layout";
import { PrintButton } from "@/components/print-button";
import { PageSetup } from "@/components/print/page-setup";
import { prisma } from "@/lib/db";
import { getProjectBySlug } from "@/lib/tenant";
import { requireTenantSession } from "@/lib/auth/guards";
import { formatCurrency, formatDate, formatDateTime, money } from "@/lib/utils";

export const metadata = { title: "Fee receipt" };

export default async function FeeReceiptPage({
  params,
}: {
  params: Promise<{ project: string; id: string }>;
}) {
  const { project: slug, id } = await params;
  const project = await getProjectBySlug(slug);
  if (!project) notFound();
  await requireTenantSession(project);

  const transaction = await prisma.feeTransaction.findFirst({
    where: { id, projectId: project.id, type: "CREDIT" },
    include: {
      student: {
        include: {
          class: { select: { name: true } },
          house: { select: { name: true } },
        },
      },
      invoice: { include: { items: true } },
    },
  });
  if (!transaction) notFound();

  const received = money(transaction.amount);
  const invoice = transaction.invoice;
  const settings = project.settings;
  const receiptNo = `R-${transaction.id.slice(-8).toUpperCase()}`;

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          title="Fee receipt"
          description={`${receiptNo} · ${transaction.student.name}`}
          actions={<PrintButton label="Print receipt" />}
        />
      </div>

      <PageSetup size="A4 portrait" margin="15mm" />
      <div className="print-sheet mx-auto max-w-[180mm] text-slate-900">
        <div className="border-b-2 border-slate-800 pb-3 text-center">
          {settings?.headerUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={settings.headerUrl} alt={settings.orgName} className="mx-auto max-h-24 w-auto" />
          ) : (
            <>
              {settings?.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={settings.logoUrl} alt="" className="mx-auto mb-1 h-14 w-14 object-contain" />
              ) : null}
              <p className="text-xl font-bold uppercase">{settings?.orgName ?? project.name}</p>
              {settings?.address ? <p className="text-xs">{settings.address}</p> : null}
              {settings?.phone ? <p className="text-xs">Phone: {settings.phone}</p> : null}
            </>
          )}
          <p className="mt-2 inline-block rounded-md border border-slate-800 px-4 py-1 text-sm font-semibold uppercase tracking-wide">
            Fee receipt
          </p>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-x-8 gap-y-1 text-sm">
          <p>
            <span className="text-slate-500">Receipt no.:</span>{" "}
            <span className="font-semibold">{receiptNo}</span>
          </p>
          <p className="text-right">
            <span className="text-slate-500">Date:</span> {formatDateTime(transaction.date)}
          </p>
          <p>
            <span className="text-slate-500">Student:</span>{" "}
            <span className="font-semibold">{transaction.student.name}</span>
          </p>
          <p className="text-right">
            <span className="text-slate-500">Student ID:</span> {transaction.student.code}
          </p>
          <p>
            <span className="text-slate-500">Class / section:</span>{" "}
            {transaction.student.class.name} / {transaction.student.house.name}
          </p>
          <p className="text-right">
            <span className="text-slate-500">Roll:</span> {transaction.student.roll}
          </p>
          {invoice ? (
            <>
              <p>
                <span className="text-slate-500">Bill:</span> {invoice.number}
              </p>
              <p className="text-right">
                <span className="text-slate-500">Bill date:</span>{" "}
                {formatDate(invoice.billDate)}
              </p>
            </>
          ) : null}
        </div>

        <table className="print-table mt-4 w-full text-sm">
          <thead>
            <tr>
              <th className="w-10">Sl</th>
              <th className="text-left">Description</th>
              <th className="w-32">Amount</th>
            </tr>
          </thead>
          <tbody>
            {invoice ? (
              invoice.items.map((item, index) => (
                <tr key={item.id}>
                  <td className="text-center">{index + 1}</td>
                  <td className="text-left">{item.description}</td>
                  <td className="text-right">{formatCurrency(money(item.amount))}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="text-center">1</td>
                <td className="text-left">{transaction.remarks ?? "Payment"}</td>
                <td className="text-right">{formatCurrency(received)}</td>
              </tr>
            )}
            <tr>
              <td colSpan={2} className="text-right font-semibold">
                Paid now ({transaction.method ?? "cash"})
                {transaction.reference ? ` · ref ${transaction.reference}` : ""}
              </td>
              <td className="text-right font-bold">{formatCurrency(received)}</td>
            </tr>
            {invoice ? (
              <>
                <tr>
                  <td colSpan={2} className="text-right">
                    Bill total
                  </td>
                  <td className="text-right">{formatCurrency(money(invoice.amount))}</td>
                </tr>
                <tr>
                  <td colSpan={2} className="text-right">
                    Paid in total
                  </td>
                  <td className="text-right">{formatCurrency(money(invoice.amountPaid))}</td>
                </tr>
                <tr>
                  <td colSpan={2} className="text-right font-semibold">
                    Still due on this bill
                  </td>
                  <td className="text-right font-semibold">
                    {formatCurrency(Math.max(0, money(invoice.amount) - money(invoice.amountPaid)))}
                  </td>
                </tr>
              </>
            ) : null}
          </tbody>
        </table>

        {transaction.rolledBack ? (
          <p className="mt-3 rounded border border-slate-800 p-2 text-center text-xs font-semibold uppercase">
            This payment was rolled back on{" "}
            {transaction.rolledBackAt ? formatDateTime(transaction.rolledBackAt) : "a later date"}.
          </p>
        ) : null}

        <div className="mt-10 flex justify-between text-xs">
          <p className="border-t border-slate-500 pt-1">Received by</p>
          <p className="border-t border-slate-500 pt-1">
            {settings?.principalName ?? "Principal"}
          </p>
        </div>
      </div>
    </div>
  );
}
