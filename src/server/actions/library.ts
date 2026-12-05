"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import {
  auditTenant,
  dateOnly,
  errorMessage,
  int,
  optionalText,
  requireActionPermission,
  requireActionSession,
  text,
  type FormState,
} from "./tenant-shared";

export async function saveBook(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    const id = optionalText(formData, "id");
    if (id) await requireActionPermission(session, "Library", "edit");
    else await requireActionPermission(session, "Library", "add");

    const title = text(formData, "title");
    const totalCopies = int(formData, "totalCopies", 1);
    if (!title) return { error: "Book title is required." };
    if (!Number.isFinite(totalCopies) || totalCopies < 0) {
      return { error: "Total copies must be zero or more." };
    }

    const data = {
      title,
      author: optionalText(formData, "author"),
      isbn: optionalText(formData, "isbn"),
      category: optionalText(formData, "category"),
      shelf: optionalText(formData, "shelf"),
      totalCopies,
    };

    if (id) {
      const book = await prisma.book.findFirst({
        where: { id, projectId: session.projectId },
        include: { issues: { where: { status: "ISSUED" } } },
      });
      if (!book) return { error: "Book not found." };
      const issued = book.issues.length;
      if (totalCopies < issued) {
        return {
          error: `${issued} cop${issued === 1 ? "y is" : "ies are"} still issued. Take them back first.`,
        };
      }
      await prisma.book.update({
        where: { id },
        data: { ...data, availableCopies: totalCopies - issued },
      });
      await auditTenant(session, "UPDATE", "Book", id, { title });
    } else {
      const created = await prisma.book.create({
        data: {
          projectId: session.projectId,
          ...data,
          availableCopies: totalCopies,
        },
      });
      await auditTenant(session, "CREATE", "Book", created.id, { title });
    }
    revalidatePath(`/t/${session.projectSlug}/library`);
    return { success: "Book saved." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function deleteBook(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Library", "delete");
    const id = text(formData, "id");
    const book = await prisma.book.findFirst({
      where: { id, projectId: session.projectId },
      include: { issues: { where: { status: "ISSUED" } } },
    });
    if (!book) return { error: "Book not found." };
    if (book.issues.length > 0) {
      return { error: "This book still has issued copies. Take them back first." };
    }
    await prisma.book.update({
      where: { id },
      data: { deletedAt: new Date(), status: false },
    });
    await auditTenant(session, "DELETE", "Book", id);
    revalidatePath(`/t/${session.projectSlug}/library`);
    return { success: "Book removed." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function issueBook(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Library", "add");
    const bookId = text(formData, "bookId");
    const borrower = text(formData, "borrower");
    const dueDate = dateOnly(formData, "dueDate");

    if (!bookId) return { error: "Select a book." };
    if (!borrower.includes(":")) return { error: "Select the borrower." };
    if (!dueDate) return { error: "Select a due date." };
    const [borrowerType, borrowerId] = borrower.split(":") as [
      "STUDENT" | "TEACHER",
      string,
    ];
    if (!["STUDENT", "TEACHER"].includes(borrowerType) || !borrowerId) {
      return { error: "Select a student or a teacher." };
    }

    const book = await prisma.book.findFirst({
      where: { id: bookId, projectId: session.projectId, deletedAt: null, status: true },
    });
    if (!book) return { error: "Book not found." };
    if (book.availableCopies <= 0) {
      return { error: "No copies of this book are available." };
    }

    const borrowerWhere = {
      id: borrowerId,
      projectId: session.projectId,
      deletedAt: null,
    };
    const borrowerRecord =
      borrowerType === "STUDENT"
        ? await prisma.student.findFirst({
            where: { ...borrowerWhere, status: "ACTIVE" },
            select: { id: true },
          })
        : await prisma.teacher.findFirst({
            where: borrowerWhere,
            select: { id: true },
          });
    if (!borrowerRecord) return { error: "Borrower not found." };

    const issued = await prisma.$transaction(async (tx) => {
      const record = await tx.bookIssue.create({
        data: {
          projectId: session.projectId,
          bookId,
          studentId: borrowerType === "STUDENT" ? borrowerId : null,
          teacherId: borrowerType === "TEACHER" ? borrowerId : null,
          dueDate,
        },
      });
      await tx.book.update({
        where: { id: bookId },
        data: { availableCopies: { decrement: 1 } },
      });
      return record;
    });
    await auditTenant(session, "ISSUE", "BookIssue", issued.id, {
      bookId,
      borrowerType,
    });
    revalidatePath(`/t/${session.projectSlug}/library`);
    revalidatePath(`/t/${session.projectSlug}/library/issues`);
    revalidatePath(`/t/${session.projectSlug}/my/library`);
    return { success: "Book issued." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

export async function returnBook(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const session = await requireActionSession();
    await requireActionPermission(session, "Library", "edit");
    const id = text(formData, "id");
    const issue = await prisma.bookIssue.findFirst({
      where: { id, projectId: session.projectId },
    });
    if (!issue) return { error: "Issue record not found." };
    if (issue.status === "RETURNED") {
      return { error: "This book was already returned." };
    }

    await prisma.$transaction([
      prisma.bookIssue.update({
        where: { id },
        data: {
          status: "RETURNED",
          returnedAt: new Date(),
          returnNote: optionalText(formData, "returnNote"),
        },
      }),
      prisma.book.update({
        where: { id: issue.bookId },
        data: { availableCopies: { increment: 1 } },
      }),
    ]);
    await auditTenant(session, "RETURN", "BookIssue", id);
    revalidatePath(`/t/${session.projectSlug}/library`);
    revalidatePath(`/t/${session.projectSlug}/library/issues`);
    revalidatePath(`/t/${session.projectSlug}/my/library`);
    return { success: "Book returned." };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}
