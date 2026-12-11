import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Admit cards carry a QR code that opens a public verification page. The link
 * is signed so that only a card the office printed opens it: a student id and
 * an exam id on their own — which are easy to guess or reuse — prove nothing.
 */
const PURPOSE = "admit-card:";
const SIGNATURE_LENGTH = 32;

function signatureFor(studentId: string, examId: string): string | null {
  const secret = process.env.AUTH_SECRET;
  if (!secret) return null;
  return createHmac("sha256", secret)
    .update(PURPOSE + studentId + ":" + examId)
    .digest("hex")
    .slice(0, SIGNATURE_LENGTH);
}

/** The query string of a card's verification link, or null without a signing secret. */
export function admitVerifyQuery(
  studentId: string,
  examId: string,
): string | null {
  const signature = signatureFor(studentId, examId);
  if (!signature) return null;
  const params = new URLSearchParams({ s: studentId, e: examId, k: signature });
  return params.toString();
}

export function verifyAdmitCardLink(
  studentId: string,
  examId: string,
  signature: string | null | undefined,
): boolean {
  const expected = signatureFor(studentId, examId);
  if (!expected || !signature || signature.length !== expected.length) {
    return false;
  }
  return timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
}
