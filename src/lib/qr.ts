import "server-only";
import QRCode from "qrcode";

/** QR code as a data URL an `<img>` can show; null when it cannot be drawn. */
export async function qrDataUrl(text: string, width = 120): Promise<string | null> {
  try {
    return await QRCode.toDataURL(text, { margin: 1, width });
  } catch {
    return null;
  }
}
