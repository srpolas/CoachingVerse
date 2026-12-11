import { NextResponse, type NextRequest } from "next/server";
import { getSession } from "@/lib/auth/session";
import {
  EXPORT_FORMATS,
  exportFileName,
  parseExportSheet,
  toCsv,
  toWordHtml,
  type ExportFormat,
} from "@/lib/table-export";
import { toXlsx } from "@/lib/table-export-xlsx";

export const dynamic = "force-dynamic";

const TYPES: Record<ExportFormat, { mime: string; extension: string }> = {
  csv: { mime: "text/csv; charset=utf-8", extension: "csv" },
  xlsx: {
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    extension: "xlsx",
  },
  doc: { mime: "application/msword", extension: "doc" },
};

/**
 * Turns a table the page already shows into a CSV, Excel or Word download.
 * The browser posts the grid; only a signed-in account can use it.
 */
export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session || session.kind !== "tenant") {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > 8_000_000) {
    return NextResponse.json({ error: "The table is too large to export." }, { status: 413 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Could not read the export request." }, { status: 400 });
  }

  const format = body.format as ExportFormat;
  if (!EXPORT_FORMATS.includes(format)) {
    return NextResponse.json({ error: "Unknown export format." }, { status: 400 });
  }
  const sheet = parseExportSheet(body.sheet);
  if (!sheet) {
    return NextResponse.json({ error: "There is nothing to export." }, { status: 400 });
  }
  const fileName = exportFileName(
    typeof body.fileName === "string" ? body.fileName : sheet.title,
  );
  const type = TYPES[format];

  const payload: BodyInit =
    format === "xlsx"
      ? new Uint8Array(await toXlsx(sheet))
      : format === "doc"
        ? toWordHtml(sheet, { landscape: body.landscape === true })
        : toCsv(sheet);

  return new Response(payload, {
    headers: {
      "content-type": type.mime,
      "content-disposition": `attachment; filename="${fileName}.${type.extension}"`,
      "cache-control": "no-store",
    },
  });
}
