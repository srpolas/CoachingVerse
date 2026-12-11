import { afterEach, describe, expect, it, vi } from "vitest";
import {
  admitVerifyQuery,
  verifyAdmitCardLink,
} from "@/lib/admit-verify";

describe("admit card verification links", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("signs the student and exam, and accepts only that signature", () => {
    vi.stubEnv("AUTH_SECRET", "test-secret");
    const query = new URLSearchParams(admitVerifyQuery("student-1", "exam-1") ?? "");
    expect(Object.fromEntries(query)).toMatchObject({ s: "student-1", e: "exam-1" });
    const signature = query.get("k");
    expect(signature).toHaveLength(32);

    expect(verifyAdmitCardLink("student-1", "exam-1", signature)).toBe(true);
    expect(verifyAdmitCardLink("student-2", "exam-1", signature)).toBe(false);
    expect(verifyAdmitCardLink("student-1", "exam-2", signature)).toBe(false);
    expect(verifyAdmitCardLink("student-1", "exam-1", `${signature?.slice(0, 31)}0`)).toBe(false);
    expect(verifyAdmitCardLink("student-1", "exam-1", undefined)).toBe(false);
  });

  it("changes with the signing secret", () => {
    vi.stubEnv("AUTH_SECRET", "first");
    const first = admitVerifyQuery("student-1", "exam-1");
    vi.stubEnv("AUTH_SECRET", "second");
    const second = admitVerifyQuery("student-1", "exam-1");
    expect(first).not.toBe(second);
  });

  it("issues no link without a secret", () => {
    vi.stubEnv("AUTH_SECRET", "");
    expect(admitVerifyQuery("student-1", "exam-1")).toBeNull();
  });
});
