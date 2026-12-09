// «الملفات كبيرة» must not end an analysis. The AI reads at most ~22 MB of files per request,
// but most of a PDF's bytes are fonts and images — its text is a tiny fraction. When a student's
// files are too heavy, we swap the heaviest PDFs for their extracted text (largest first) until the
// set fits. Scanned PDFs (no text layer) can't be shrunk this way and are left as they are.
import type { UploadedFile } from "./engine.js";

const MIN_TEXT = 400; // less than this means a scanned PDF: its text is useless

export async function pdfText(buf: Buffer): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const { text } = await extractText(pdf, { mergePages: true });
  return String(text).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export async function shrinkToFit(files: UploadedFile[], maxBytes: number, toText: (b: Buffer) => Promise<string> = pdfText): Promise<{ files: UploadedFile[]; converted: number }> {
  const total = (fs: UploadedFile[]) => fs.reduce((n, f) => n + f.buffer.length, 0);
  if (total(files) <= maxBytes) return { files, converted: 0 };
  const out = [...files];
  const order = out.map((f, i) => ({ f, i })).filter((x) => x.f.mimetype === "application/pdf").sort((a, b) => b.f.buffer.length - a.f.buffer.length);
  let converted = 0;
  for (const { f, i } of order) {
    if (total(out) <= maxBytes) break;
    try {
      const text = await toText(f.buffer);
      if (text.length < MIN_TEXT) continue;
      out[i] = { buffer: Buffer.from(`[نص الملف «${f.originalname}»]\n${text}`, "utf8"), mimetype: "text/plain", originalname: `${f.originalname}.txt` };
      converted++;
    } catch { /* unreadable PDF: leave it */ }
  }
  if (total(out) > maxBytes) throw new Error("too_large");
  return { files: out, converted };
}
