import "server-only";
import { PDFDocument } from "pdf-lib";

// A4 in points. Every page of the prepared file is A4, so the printer uses A4 paper.
const A4 = { w: 595.28, h: 841.89 };

// "1-3,5" -> [1,2,3,5]. Blank means every page. Returns an error message when the range is wrong.
export function parseRange(spec: string, max: number): number[] | string {
  const s = spec.trim();
  if (!s) return Array.from({ length: max }, (_, i) => i + 1);
  const out = new Set<number>();
  for (const part of s.split(",")) {
    const m = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    if (!m) return `"${part.trim()}" is not a page range. Use numbers like 1-3,5.`;
    const a = Number(m[1]), b = m[2] ? Number(m[2]) : a;
    if (a < 1 || b > max || a > b) return `Pages must be between 1 and ${max}.`;
    for (let p = a; p <= b; p++) out.add(p);
  }
  return [...out].sort((x, y) => x - y);
}

type Input = { bytes: Uint8Array; mime: string; pages: number };

// Builds one A4 print file from the chosen files and pages. Sides and copies are chosen in the print dialog.
export async function buildPrintPdf(inputs: Input[], range: string, landscape: boolean): Promise<Uint8Array | string> {
  const out = await PDFDocument.create();
  const [pw, ph] = landscape ? [A4.h, A4.w] : [A4.w, A4.h];
  for (const input of inputs) {
    if (input.mime === "application/pdf") {
      const src = await PDFDocument.load(input.bytes);
      const wanted = parseRange(range, src.getPageCount());
      if (typeof wanted === "string") return wanted;
      const embedded = await out.embedPages(wanted.map(i => src.getPage(i - 1)));
      for (const e of embedded) {
        const page = out.addPage([pw, ph]);
        const k = Math.min((pw - 36) / e.width, (ph - 36) / e.height);
        const width = e.width * k, height = e.height * k;
        page.drawPage(e, { x: (pw - width) / 2, y: (ph - height) / 2, width, height });
      }
    } else {
      const img = input.mime === "image/png" ? await out.embedPng(input.bytes) : await out.embedJpg(input.bytes);
      const page = out.addPage([pw, ph]);
      const { width, height } = img.scaleToFit(pw - 36, ph - 36);
      page.drawImage(img, { x: (pw - width) / 2, y: (ph - height) / 2, width, height });
    }
  }
  if (out.getPageCount() === 0) return "Nothing to print. Check the page range.";
  return out.save();
}
