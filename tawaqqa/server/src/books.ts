/**
 * «ارفع المادة كاملة» — a whole textbook (up to 50 MB) is split on the server into a few large page
 * ranges; each range is one AI call (requests/day are the scarce unit on the free tier, so parts are
 * big, sized by bytes and pages), then a short text-only merge builds the whole-book map.
 */
import { PDFDocument } from "pdf-lib";

export interface Part {
  from: number; // 1-based, inclusive
  to: number;
  status: "todo" | "done" | "failed";
  result?: unknown;
}

const INLINE_BYTES = 17 * 1024 * 1024; // keep each part inline-sized (no Files API round trip)
const MAX_PAGES_PER_PART = Number(process.env.BOOK_PAGES_PER_PART || 120);

export async function pdfPageCount(buf: Buffer): Promise<number> {
  const doc = await PDFDocument.load(buf, { ignoreEncryption: true, updateMetadata: false });
  return doc.getPageCount();
}

/** Few, large parts: as many pages as fit in ~17 MB and ≤ MAX_PAGES_PER_PART. */
export function planParts(pages: number, bytes: number): Part[] {
  const perPage = Math.max(1, bytes / Math.max(1, pages));
  const size = Math.max(10, Math.min(MAX_PAGES_PER_PART, Math.floor(INLINE_BYTES / perPage)));
  const parts: Part[] = [];
  for (let from = 1; from <= pages; from += size) parts.push({ from, to: Math.min(pages, from + size - 1), status: "todo" });
  return parts;
}

/** A new PDF holding pages [from..to] (1-based) of the source. */
export async function extractPages(buf: Buffer, from: number, to: number): Promise<Buffer> {
  const src = await PDFDocument.load(buf, { ignoreEncryption: true, updateMetadata: false });
  const out = await PDFDocument.create();
  const idx = Array.from({ length: to - from + 1 }, (_, i) => from - 1 + i).filter((i) => i < src.getPageCount());
  const pages = await out.copyPages(src, idx);
  pages.forEach((p) => out.addPage(p));
  return Buffer.from(await out.save({ useObjectStreams: true }));
}
