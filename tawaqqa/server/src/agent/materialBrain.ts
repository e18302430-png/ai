/**
 * «🧠 مخ المادة»: the text of the files a student analysed, in small searchable passages (0039).
 * Reading costs nothing: PDF text is extracted locally (unpdf), plain text as is, and photos only when
 * their transcript is already remembered from the analysis. The tutor then:
 *  - gets the passages that match the question (better, grounded answers, from THEIR file), and
 *  - when every AI is busy or the free questions are used up, answers from them directly (zero tokens).
 * Every failure (table missing before 0039, odd file) just means «no passages»: nothing else changes.
 */
import * as cloud from "../cloud.js";
import { memory, readKey, type UploadedFile } from "../engine.js";
import { words } from "./fromMaterial.js";

const CHUNK = 900;
const MAX_CHUNKS = 400;

export type Passage = { file: string; body: string };

/** The text of one file, without any AI. */
export async function fileText(f: UploadedFile): Promise<string> {
  try {
    if (f.mimetype === "text/plain") return f.buffer.toString("utf8");
    if (f.mimetype === "application/pdf") {
      const { extractText, getDocumentProxy } = await import("unpdf");
      const { text } = await extractText(await getDocumentProxy(new Uint8Array(f.buffer)), { mergePages: false });
      const pages = (Array.isArray(text) ? text : [String(text)]).map((p) => p.trim());
      // A scanned PDF has (almost) no text layer: use its transcript if the analysis already made one.
      if (pages.join("").replace(/\s+/g, "").length < 40 * Math.max(1, pages.length)) return await remembered(f);
      return pages.join("\n\n");
    }
    if (/^image\//.test(f.mimetype)) return await remembered(f);
  } catch { /* unreadable: no passages */ }
  return "";
}
async function remembered(f: UploadedFile): Promise<string> {
  const v = (await memory.store?.getMany([readKey(f)]).catch(() => null))?.get(readKey(f)) as { text?: string } | undefined;
  return typeof v?.text === "string" ? v.text : "";
}

/** Paragraph-aware passages of ~900 characters. */
export function chunk(text: string, size = CHUNK): string[] {
  const paras = text.replace(/\r/g, "").split(/\n\s*\n|(?<=[.!؟?])\s+(?=\S)/).map((p) => p.replace(/[ \t]+/g, " ").trim()).filter((p) => p.length > 2);
  const out: string[] = [];
  let cur = "";
  for (const p of paras) {
    if (cur && cur.length + p.length + 1 > size) { out.push(cur); cur = ""; }
    if (p.length > size) { for (let i = 0; i < p.length; i += size) out.push(p.slice(i, i + size)); continue; }
    cur = cur ? `${cur}\n${p}` : p;
  }
  if (cur) out.push(cur);
  return out.filter((c) => c.replace(/\s+/g, "").length >= 30);
}

/**
 * Ch.9 «هيكل الملف»: a heading line («الفصل الثاني», «الدرس ٣: …», «Chapter 4», «1. Ohm's law») opens a section.
 * Pure and cheap (no AI). A line counts only when it is short, has no sentence end, and starts like a heading.
 */
// \b does not see Arabic letters as word characters: end each heading word with an explicit lookahead.
const HEAD = /^(?:(?:ال)?(?:فصل|باب|وحدة|درس|محاضرة|موضوع)(?=[\s:\-–]|$)|(?:chapter|unit|lesson|lecture|section|part)(?=[\s:\-–]|$)|[0-9٠-٩]{1,2}\s*[-.)]\s*\S)/iu;
export function isHeading(line: string): boolean {
  const l = line.trim();
  return l.length >= 3 && l.length <= 80 && !/[.!؟?،,:;]\s*$/.test(l.replace(/:\s*$/, "")) && l.split(/\s+/).length <= 10 && HEAD.test(l);
}
export function sections(text: string): { heading: string; body: string }[] {
  const out: { heading: string; body: string }[] = [];
  let cur = { heading: "", body: "" };
  for (const line of text.replace(/\r/g, "").split("\n")) {
    if (isHeading(line)) {
      if (cur.body.trim() || cur.heading) out.push(cur);
      cur = { heading: line.trim().replace(/:\s*$/, ""), body: "" };
    } else cur.body += `${line}\n`;
  }
  if (cur.body.trim() || cur.heading) out.push(cur);
  return out.filter((s) => s.body.trim());
}
/** Passages that remember the section they came from («【الدرس ٣】»), so a quote says where it is in the file. */
export const structuredChunks = (text: string, size = CHUNK) =>
  sections(text).flatMap((s) => chunk(s.body, size).map((c) => (s.heading ? `【${s.heading}】\n${c}` : c)));

/** Saves the passages of an analysis (replacing any earlier ones). Never throws. */
export async function remember(uid: string, analysisId: string, files: UploadedFile[]): Promise<number> {
  if (!cloud.cloudMode || !files.length) return 0;
  try {
    const rows: { user_id: string; analysis_id: string; file: string; idx: number; body: string; norm: string }[] = [];
    for (const f of files) {
      const text = await fileText(f);
      structuredChunks(text).forEach((body, idx) => rows.push({ user_id: uid, analysis_id: analysisId, file: f.originalname.slice(0, 120), idx, body, norm: words(body).join(" ") }));
      if (rows.length >= MAX_CHUNKS) break;
    }
    if (!rows.length) return 0;
    const db = cloud.admin!;
    await db.from("material_chunks").delete().eq("analysis_id", analysisId);
    for (let i = 0; i < Math.min(rows.length, MAX_CHUNKS); i += 100) {
      const { error } = await db.from("material_chunks").insert(rows.slice(i, Math.min(i + 100, MAX_CHUNKS)));
      if (error) { console.error("material brain", error.message); return i; }
    }
    return Math.min(rows.length, MAX_CHUNKS);
  } catch (e) {
    console.error("material brain", (e as Error).message);
    return 0;
  }
}

/** The passages of the student's own analysis that best match the question. */
export async function search(uid: string, analysisId: string | null | undefined, question: string, k = 4): Promise<Passage[]> {
  if (!cloud.cloudMode || !analysisId) return [];
  const w = [...new Set(words(question))].filter((x) => x.length > 1).slice(0, 12);
  if (!w.length) return [];
  try {
    // Ch.13: ask Postgres (FTS, ts_rank) for twice as many, then rerank by coverage + phrase order.
    const { data, error } = await cloud.admin!.rpc("match_material", { p_user: uid, p_analysis: analysisId, p_words: w, p_k: Math.min(8, k * 2) });
    if (error || !Array.isArray(data)) return [];
    return rerank(question, (data as { file: string; body: string }[]).map((r) => ({ file: r.file, body: r.body }))).slice(0, k);
  } catch { return []; }
}

/**
 * Pure (Ch.13): rerank candidate passages for a question. ts_rank favours a passage that repeats ONE word;
 * a student's question is answered by the passage that has MOST of its words (rarer words count more)
 * and keeps them in the same order («قانون أوم» beats «أوم … قانون»). Ties keep the database order.
 */
export function rerank(question: string, ps: Passage[]): Passage[] {
  const q = [...new Set(words(question))];
  if (!q.length || ps.length < 2) return ps;
  const docs = ps.map((p) => words(p.body));
  const has = (d: string[], w: string) => d.some((x) => x === w || (w.length > 3 && x.startsWith(w)));
  const idf = new Map(q.map((w) => [w, Math.log(1 + ps.length / (1 + docs.filter((d) => has(d, w)).length))]));
  const pairs = q.slice(1).map((w, i) => `${q[i]} ${w}`);
  const score = (d: string[]) => {
    const cover = q.reduce((n, w) => n + (has(d, w) ? idf.get(w)! : 0), 0);
    const joined = ` ${d.join(" ")} `;
    const phrase = pairs.filter((p) => joined.includes(` ${p} `)).length;
    return cover + 0.5 * phrase;
  };
  return ps.map((p, i) => ({ p, i, s: score(docs[i]) })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.p);
}

/** Passages as context for the AI (marked as data). */
export const asContext = (ps: Passage[]) =>
  ps.length ? `\n\n<student_file_passages>\n${ps.map((p, i) => `[${i + 1}] (${p.file})\n${p.body}`).join("\n\n")}\n</student_file_passages>` : "";

/** Passages as a ready answer section (quoted from the file, nothing invented). */
export function asAnswer(ps: Passage[], lang = "ar"): string {
  if (!ps.length) return "";
  const ar = lang !== "en";
  const quote = (s: string) => (s.length > 600 ? `${s.slice(0, 600)}…` : s).split("\n").map((l) => `> ${l}`).join("\n");
  return [ar ? "📄 **من ملفاتك بالنص:**" : "📄 **Quoted from your files:**", ...ps.slice(0, 2).map((p) => `${quote(p.body)}\n— *${p.file}*`)].join("\n\n");
}
