import { NextResponse } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Admission payment confirmation callback. Gates use HMAC-SHA256 over
 * "projectSlug:applicantId:txnId:amount" with ADMISSION_PAYMENT_SECRET, so a
 * forged callback cannot mark an applicant as paid. Confirmation is idempotent.
 */
export async function POST(request: Request) {
  const secret = process.env.ADMISSION_PAYMENT_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "Payment callbacks are not configured on this deployment." },
      { status: 503 },
    );
  }

  const body = (await request.json().catch(() => null)) as {
    projectSlug?: string;
    applicantId?: string;
    txnId?: string;
    amount?: number | string;
    signature?: string;
  } | null;
  if (!body?.projectSlug || !body.applicantId || !body.txnId) {
    return NextResponse.json({ error: "Missing callback fields." }, { status: 400 });
  }

  const amount = Number(body.amount ?? 0);
  const expected = createHmac("sha256", secret)
    .update(`${body.projectSlug}:${body.applicantId}:${body.txnId}:${amount}`)
    .digest("hex");
  const given = String(body.signature ?? "");
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return NextResponse.json({ error: "Invalid signature." }, { status: 401 });
  }

  const project = await prisma.project.findUnique({
    where: { slug: body.projectSlug },
    select: { id: true },
  });
  if (!project) {
    return NextResponse.json({ error: "Unknown tenant." }, { status: 404 });
  }

  const applicant = await prisma.admissionApplicant.findFirst({
    where: { id: body.applicantId, projectId: project.id, deletedAt: null },
  });
  if (!applicant) {
    return NextResponse.json({ error: "Applicant not found." }, { status: 404 });
  }
  if (applicant.status === "PAID" || applicant.status === "SYNCED") {
    return NextResponse.json({ ok: true, duplicate: true });
  }

  await prisma.admissionApplicant.update({
    where: { id: applicant.id },
    data: { status: "PAID", txnId: body.txnId, amountPaid: amount },
  });
  return NextResponse.json({ ok: true });
}
