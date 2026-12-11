import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * The QR code on an ID card opens a public verification page. The link is
 * signed so only a card the office printed opens it; a student code on its
 * own proves nothing.
 */
const PURPOSE = "id-card:";
const SIGNATURE_LENGTH = 32;

function signatureFor(studentId: string): string | null {
  const secret = process.env.AUTH_SECRET;
  if (!secret) return null;
  return createHmac("sha256", secret)
    .update(PURPOSE + studentId)
    .digest("hex")
    .slice(0, SIGNATURE_LENGTH);
}

/** The query of an ID card's verification link, or null without a signing secret. */
export function idVerifyQuery(studentId: string): string | null {
  const signature = signatureFor(studentId);
  if (!signature) return null;
  return new URLSearchParams({ s: studentId, k: signature }).toString();
}

export function verifyIdLink(
  studentId: string,
  signature: string | null | undefined,
): boolean {
  const expected = signatureFor(studentId);
  if (!expected || !signature || signature.length !== expected.length) {
    return false;
  }
  return timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
}
