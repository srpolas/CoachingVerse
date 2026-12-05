import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

function safeName(value: string): string {
  return value.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 80) || "file";
}

/**
 * Stores a processed 300×300 JPEG for student/teacher/staff photos.
 * Returns the public URL, or null when no valid file was supplied.
 */
export async function saveProfilePhoto(
  file: FormDataEntryValue | null,
  projectId: string,
  folder: "students" | "teachers" | "staffs" | "committee",
  baseName: string,
): Promise<string | null> {
  if (!(file instanceof File) || file.size === 0) return null;
  if (!ALLOWED.has(file.type)) {
    throw new Error("Photo must be a JPEG, PNG or WebP image.");
  }
  if (file.size > MAX_BYTES) {
    throw new Error("Photo must be 5 MB or smaller.");
  }

  const input = Buffer.from(await file.arrayBuffer());
  const processed = await sharp(input)
    .rotate()
    .resize(300, 300, { fit: "cover", position: "attention" })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();

  const dir = path.join(process.cwd(), "public", "uploads", projectId, folder);
  await mkdir(dir, { recursive: true });
  const filename = `${safeName(baseName)}.jpg`;
  await writeFile(path.join(dir, filename), processed);
  return `/uploads/${projectId}/${folder}/${filename}`;
}

export async function saveBrandingImage(
  file: FormDataEntryValue | null,
  projectId: string,
  name: string,
): Promise<string | null> {
  if (!(file instanceof File) || file.size === 0) return null;
  if (!ALLOWED.has(file.type)) {
    throw new Error("Image must be a JPEG, PNG or WebP file.");
  }
  if (file.size > MAX_BYTES) {
    throw new Error("Image must be 5 MB or smaller.");
  }
  const dir = path.join(process.cwd(), "public", "uploads", projectId, "branding");
  await mkdir(dir, { recursive: true });
  const extension = file.type === "image/png" ? "png" : "jpg";
  const filename = `${safeName(name)}.${extension}`;
  await writeFile(path.join(dir, filename), Buffer.from(await file.arrayBuffer()));
  return `/uploads/${projectId}/branding/${filename}`;
}
