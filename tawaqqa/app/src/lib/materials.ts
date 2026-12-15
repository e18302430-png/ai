/**
 * «ارفع موادك» — recognises what the student uploaded before anything is sent:
 * a whole book (read in page ranges, several at once), photos of pages, handouts and notes,
 * or past exams. Pure helpers, unit-tested; page counting uses pdf-lib, loaded only when needed.
 */
import type { FileKind } from "./api";

/**
 * One analysis file may be up to 20 MB: the server downloads it from storage and reads heavy text PDFs
 * as text (shrink.ts), so the old 10 MB cut — which turned every phone-scanned lecture into a «book»
 * that had to be read alone — is gone. A bigger or longer PDF is still read as a whole book.
 */
export const ANALYSIS_FILE_MB = 20;
export const BOOK_PAGES = 150;
/** Mirror of server/src/books.ts planParts: ranges of ≤ 120 pages and ≤ ~17 MB each. */
const RANGE_PAGES = 120;
const RANGE_BYTES = 17 * 1024 * 1024;
/** Ranges read at the same time (BookTool → BOOK_LANES). */
export const BOOK_LANES = 3;

export type MaterialKind = "book" | "exam" | "notes" | "lecture" | "photo";
export interface Material {
  key: string;
  file: File;
  kind: MaterialKind;
  pages: number | null;
}

const EXAM_RE = /امتحان|امتحانات|نموذج|اختبار|ميد|فاينل|exam|final|midterm|quiz|test|paper|20\d\d|\b1[89]\d\d\b/i;
const LECTURE_RE = /محاضر|lecture|lec[\s_-]?\d|slides?|شرح/i;
const BOOK_RE = /كتاب|book|textbook|مرجع/i;

export function isPdf(file: { name: string; type: string }) {
  return file.type === "application/pdf" || /\.pdf$/i.test(file.name);
}

/** What a file most likely is, from its type, size, page count and name. */
export function classify(file: { name: string; type: string; size: number }, pages: number | null): MaterialKind {
  if (!isPdf(file)) return file.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name) ? "photo" : "notes";
  if (file.size > ANALYSIS_FILE_MB * 1024 * 1024 || (pages ?? 0) > BOOK_PAGES) return "book";
  if (EXAM_RE.test(file.name)) return "exam";
  if (LECTURE_RE.test(file.name)) return "lecture";
  if (BOOK_RE.test(file.name) && (pages ?? 0) > 60) return "book";
  return "notes";
}

/** The analysis engine's file kinds. Photos default to notes; the student can mark them as an exam. */
export function fileKindOf(kind: MaterialKind): FileKind {
  return kind === "exam" ? "past_exam" : kind === "lecture" ? "lecture" : "notes";
}

/** A readable subject guess from the first file name ("Physics_ch3-final.pdf" → "Physics ch3"). */
export function guessSubject(name: string): string {
  const base = name.replace(/\.[a-z0-9]{2,5}$/i, "").replace(/[_\-.]+/g, " ");
  const cleaned = base
    .replace(EXAM_RE, " ").replace(LECTURE_RE, " ").replace(BOOK_RE, " ")
    // Phone / scanner / WhatsApp names carry no subject («IMG-…-WA0003», «Screenshot …», «CamScanner …», «Document 3»).
    .replace(/\b(img|image|images|scan|scanned|scanner|camscanner|photo|picture|pic|whatsapp|wa\d*|dsc|pxl|screenshot|screen|shot|document|doc|docs|new|untitled|download|downloads|file|copy|at|notes?|summary|handout)\b/gi, " ")
    .replace(/(^|\s)(ملزمة|ملزمه|مذكرة|مذكره|ملخص|كشكول|صورة|صوره|واتساب|واتس|بتاريخ|لقطة|شاشة|الشاشة|ملف|مستند|جديد|نسخة)(?=\s|$)/g, " ")
    .replace(/\(\d+\)/g, " ")
    .replace(/\d{4,}/g, " ")
    .replace(/\s+/g, " ").trim();
  // Only numbers left (a date or a time from the file name) → no subject. «Calculus 2» keeps its 2.
  return cleaned.length >= 2 && /\p{L}{2,}/u.test(cleaned) ? cleaned.slice(0, 60) : "";
}

/** How a whole book will be read: number of ranges, rounds when BOOK_LANES run at once. */
export function bookPlan(pages: number, bytes: number) {
  const perPage = Math.max(1, bytes / Math.max(1, pages));
  const size = Math.max(10, Math.min(RANGE_PAGES, Math.floor(RANGE_BYTES / perPage)));
  const ranges = Math.max(1, Math.ceil(pages / size));
  const rounds = Math.ceil(ranges / BOOK_LANES);
  return { ranges, size, rounds };
}

export async function pdfPages(file: File): Promise<number | null> {
  try {
    const { PDFDocument } = await import("pdf-lib");
    const doc = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false });
    return doc.getPageCount();
  } catch {
    return null;
  }
}

/** «4 صفحات» / «22 صفحة» — Arabic number agreement for page counts. */
export function pagesLabel(n: number, ar: boolean): string {
  if (!ar) return `${n} page${n === 1 ? "" : "s"}`;
  if (n === 1) return "صفحة واحدة";
  if (n === 2) return "صفحتين";
  return n <= 10 ? `${n} صفحات` : `${n} صفحة`;
}

/** Is the selection ready, and if not, why (shown to the student as is). */
/** The server downloads up to 80 MB per analysis and reads heavy PDFs as text to fit; past that we stop early. */
export const MAX_ANALYSIS_MB = 75;
/** Same as MAX_FILES on the server (/api/analyze rejects more files in one analysis). */
export const MAX_FILES_PER_ANALYSIS = 20;

export function selectionProblem(items: Material[], cloud: boolean, ar: boolean, groupOf: (m: Material) => string = () => ""): string | null {
  const tr = (a: string, e: string) => (ar ? a : e);
  if (!items.length) return tr("ارفع ملف واحد على الأقل عشان نبدأ.", "Upload at least one file to start.");
  const books = items.filter((m) => m.kind === "book");
  if (books.length > 1) return tr("كل كتاب كامل بيتقرا لوحده. ارفع كتاب واحد دلوقتي، والتاني بعده.", "Each whole book is read on its own. Upload one now and the next one after.");
  if (books.length === 1 && items.length > 1) return tr("الكتاب الكامل بيتقرا لوحده. شيل الملفات التانية دلوقتي، وضيفها بعد ما الكتاب يخلص.", "A whole book is read on its own. Remove the other files for now and add them after.");
  if (books.length === 1 && !cloud) return tr("قراءة الكتاب الكامل محتاجة تسجيل دخول بحسابك. أو ارفع الفصول المهمة كملفات أصغر من 10 ميجا.", "Reading a whole book needs a signed-in account. Or upload key chapters under 10 MB each.");
  const limit = cloud ? ANALYSIS_FILE_MB : 10; // without an account files go straight to the server (10 MB)
  const big = items.find((m) => m.kind !== "book" && m.file.size > limit * 1024 * 1024);
  if (big) return tr(`«${big.file.name.slice(0, 40)}» أكبر من ${limit} ميجا. لو ده كتاب كامل اختار نوعه «كتاب»، أو اضغطه (مثلًا بـ ilovepdf).`, `“${big.file.name.slice(0, 40)}” is over ${limit} MB. If it's a whole book mark it as a book, or compress it.`);
  // Each subject is analysed on its own: its files together must fit in one analysis.
  const totals = new Map<string, number>();
  for (const m of items) if (m.kind !== "book") totals.set(groupOf(m), (totals.get(groupOf(m)) ?? 0) + m.file.size);
  const heavy = [...totals.values()].find((t) => t > MAX_ANALYSIS_MB * 1024 * 1024);
  if (heavy) return tr(`ملفات المادة الواحدة مع بعض ${Math.round(heavy / 1048576)} ميجا، والحد ${MAX_ANALYSIS_MB} ميجا. ابدأ بأهم الملفات (الامتحانات القديمة الأول)، وضيف الباقي بعد التحليل.`, `This subject's files total ${Math.round(heavy / 1048576)} MB (limit ${MAX_ANALYSIS_MB} MB). Start with the key files (past exams first) and add the rest after.`);
  // The server takes up to MAX_FILES_PER_ANALYSIS files per analysis: say so before anything is uploaded.
  const counts = new Map<string, number>();
  for (const m of items) if (m.kind !== "book") counts.set(groupOf(m), (counts.get(groupOf(m)) ?? 0) + 1);
  const many = [...counts.values()].find((n) => n > MAX_FILES_PER_ANALYSIS);
  if (many) return tr(`المادة الواحدة فيها ${many} ملف، والحد ${MAX_FILES_PER_ANALYSIS} ملف للمادة في المرة. ابدأ بأهم ${MAX_FILES_PER_ANALYSIS} (الامتحانات القديمة الأول)، وضيف الباقي بعد التحليل.`, `One subject has ${many} files; the limit is ${MAX_FILES_PER_ANALYSIS} per subject at a time. Start with the key ${MAX_FILES_PER_ANALYSIS} (past exams first) and add the rest after.`);
  if (books.length === 1 && books[0].file.size > 50 * 1024 * 1024) return tr("الكتاب أكبر من 50 ميجا. اضغطه (مثلًا بـ ilovepdf) أو قسّمه نصّين.", "The book is over 50 MB. Compress it or split it in two.");
  return null;
}
