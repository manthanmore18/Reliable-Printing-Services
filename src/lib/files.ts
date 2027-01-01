import { PDFDocument } from "pdf-lib";

export const TYPES: Record<string, string> = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" };
export const MAX_FILES = 5;
export const MAX_BYTES = 20 * 1024 * 1024;

// Checks the real file contents and returns its page count. Throws if invalid.
export async function countPages(bytes: Uint8Array, type: string) {
  if (type === "application/pdf") return (await PDFDocument.load(bytes)).getPageCount(); // rejects locked PDFs
  const magic = type === "image/png" ? [0x89, 0x50, 0x4e, 0x47] : [0xff, 0xd8, 0xff];
  if (!magic.every((v, i) => bytes[i] === v)) throw new Error("Not an image");
  return 1;
}

// Each file starts on a new sheet.
export const toSheets = (pages: number[], duplex: boolean) =>
  pages.reduce((sum, p) => sum + (duplex ? Math.ceil(p / 2) : p), 0);
