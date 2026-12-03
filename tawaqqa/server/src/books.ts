/**
 * «ارفع المادة كاملة» — a whole textbook (up to 50 MB) is split on the server into a few large page
 * ranges; each range is one AI call (requests/day are the scarce unit on the free tier, so parts are
 * big, sized by bytes and pages), then a short text-only merge builds the whole-book map.
 */
import { createHash } from "node:crypto";
import { PDFDocument } from "pdf-lib";

export interface Part {
  from: number; // 1-based, inclusive
  to: number;
  status: "todo" | "done" | "failed";
  result?: unknown;
  fingerprints?: string[];
  sourceHash?: string;
  parentId?: string;
  reused?: boolean;
  changes?: EditionChanges;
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

export interface EditionChanges {
  changed: number[];
  moved: { from: number; to: number }[];
  removed: number[];
}

/** A single-page PDF has its own object numbers. Omitting document timestamps keeps identical
 * copies comparable. Unknown or expensive documents are always analysed again. */
export async function fingerprintPages(buffer: Buffer): Promise<string[] | undefined> {
  const source = await PDFDocument.load(buffer, { updateMetadata: false, ignoreEncryption: true });
  const hashes: string[] = [];
  const deadline = Date.now() + 6000;
  let bytes = 0;
  for (let index = 0; index < source.getPageCount(); index++) {
    if (Date.now() > deadline || bytes > 96 * 1024 * 1024) return undefined;
    const single = await PDFDocument.create({ updateMetadata: false });
    const [page] = await single.copyPages(source, [index]);
    single.addPage(page);
    const content = await single.save({ useObjectStreams: false });
    hashes.push(createHash("sha256").update(content).digest("hex"));
    bytes += content.byteLength;
  }
  return hashes;
}

export function compareEditions(before: string[], after: string[]): EditionChanges {
  const changed: number[] = [], removed: number[] = [], moved: EditionChanges["moved"] = [];
  const remaining = new Map<string, number[]>();
  before.forEach((hash, i) => {
    if (after[i] === hash) return;
    const positions = remaining.get(hash) ?? [];
    positions.push(i + 1);
    remaining.set(hash, positions);
  });
  after.forEach((hash, i) => {
    if (before[i] === hash) return;
    const positions = remaining.get(hash);
    const from = positions?.shift();
    if (from !== undefined) moved.push({ from, to: i + 1 });
    else changed.push(i + 1);
  });
  for (const positions of remaining.values()) removed.push(...positions);
  return { changed, moved, removed: removed.sort((a,b) => a-b) };
}

export function editionParts(parts: Part[], hashes: string[] | undefined, previous?: { id: string; parts: Part[] }) {
  if (hashes) for (const part of parts) {
    part.fingerprints = hashes.slice(part.from - 1, part.to);
    const prior = previous?.parts.find(p => p.from === part.from && p.to === part.to);
    if (prior?.status === "done" && prior.result && prior.fingerprints?.length === part.fingerprints.length &&
        prior.fingerprints.every((hash, i) => hash === part.fingerprints![i])) {
      part.result = prior.result;
      part.status = "done";
      part.reused = true;
    }
  }
  if (previous && parts.length) {
    parts[0].parentId = previous.id;
    if (hashes && previous.parts.every(p => p.fingerprints?.length === p.to - p.from + 1))
      parts[0].changes = compareEditions(previous.parts.flatMap(p => p.fingerprints!), hashes);
  }
  return parts;
}

/** Only match unique chapter titles. Repeated headings cannot identify a moved chapter. */
export function relocatedChapters(before: { title: string; pages: string }[], after: { title: string; pages: string }[]) {
  const key = (s: string) => s.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
  return after.flatMap(chapter => {
    const title = key(chapter.title);
    const prior = before.filter(c => key(c.title) === title);
    if (!title || prior.length !== 1 || after.filter(c => key(c.title) === title).length !== 1) return [];
    const from = prior[0].pages.trim(), to = chapter.pages.trim();
    return from && to && from !== to ? [{ title: chapter.title, from, to }] : [];
  });
}

/** Use definitions actually present in this edition. Ambiguous terms and duplicate definitions
 * are excluded so every question has a single verifiable answer. */
export function chapterRecall(chapters: { title: string; pages: string; terms: { term: string; meaning: string }[] }[], index: number, english: boolean) {
  const chapter = chapters[index];
  if (!chapter) return [];
  const norm = (s: string) => s.trim().normalize("NFKC").toLowerCase();
  const entries = chapters.flatMap(c => c.terms).filter(t => t.term.trim() && t.meaning.trim());
  const meanings = new Map<string, Set<string>>();
  for (const t of entries) {
    const key = norm(t.term), definitions = meanings.get(key) ?? new Set<string>();
    definitions.add(norm(t.meaning)); meanings.set(key, definitions);
  }
  const used = new Set<string>();
  return chapter.terms.flatMap((t, position) => {
    const answer = norm(t.term);
    if (used.has(answer) || meanings.get(answer)?.size !== 1) return [];
    used.add(answer);
    const distractors = new Map<string, string>();
    for (const other of entries) {
      const key = norm(other.term);
      if (key !== answer && !meanings.get(key)?.has(norm(t.meaning)) && !norm(t.meaning).includes(key)) distractors.set(key, other.term);
      if (distractors.size === 3) break;
    }
    if (!distractors.size) return [];
    const options = [...distractors.values()], correct_option = position % (options.length + 1);
    options.splice(correct_option, 0, t.term);
    return [{ stem: (english ? "Which term does the chapter define this way? " : "الفصل بيشرح أي مصطلح بالعبارة دي؟ ") + t.meaning,
      options, correct_option, concept: t.term, explanation: [chapter.title, chapter.pages, t.term, t.meaning].filter(Boolean).join(" · ") }];
  }).slice(0,6);
}
