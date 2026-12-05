/**
 * «📚 مكتبة الطالب» — however many subjects, lectures and past exams the student uploads, each SUBJECT
 * lives in ONE place:
 *   - uploads with the same subject name (any spelling: «الفيزياء» = «فيزيا» = «Physics ») are one subject;
 *   - the newest analysis is the subject's current version; older uploads stay reachable from its shelf;
 *   - lectures are numbered in the order they were added, past exams are listed with how many
 *     questions were solved, other files by kind;
 *   - subjects are ordered by today's priority (marks still missing ÷ days left).
 * Pure: no I/O, unit-tested.
 */
import { goalOf } from "./goal";
import { marksBank } from "./marks";
import { daysUntil } from "./plan";
import type { AnalysisResult, DoctorSaid, SavedAnalysis } from "./types";

const AR_MAP: [RegExp, string][] = [[/[ً-ْـ]/g, ""], [/[أإآٱ]/g, "ا"], [/ة/g, "ه"], [/ى/g, "ي"], [/ؤ/g, "و"], [/ئ/g, "ي"]];

/** A subject's identity: case, diacritics, «ال», spacing and punctuation don't matter. */
export function subjectKey(name: string): string {
  let s = (name || "").toLowerCase();
  for (const [re, to] of AR_MAP) s = s.replace(re, to);
  return s
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.replace(/^(?:وال|بال|فال|كال|لل|ال)(?=\p{L}{2})/u, ""))
    .join(" ")
    .replace(/يا$/, "ياء") // «فيزيا» = «فيزياء»
    .trim();
}

export interface ShelfLecture { key: string; n: number; title: string; at: string; from: string; tab: "lectures" | "files"; doctor: number }
export interface ShelfPaper { key: string; label: string; questions: number; solved: number; from: string }
export interface ShelfFile { key: string; title: string; kind: string; from: string }

export interface Subject {
  key: string;
  name: string;
  /** The current version (newest analysis) — what the path, plan and tutor use. */
  main: SavedAnalysis;
  /** Every upload of this subject, newest first. */
  versions: SavedAnalysis[];
  lectures: ShelfLecture[];
  papers: ShelfPaper[];
  files: ShelfFile[];
  now: number;
  goal: number | null;
  days: number | null;
  /** Higher = study it first today. -1 when its exam has passed. */
  priority: number;
}

const tkey = (s: string) => subjectKey(s).replace(/\s+/g, "");

export function buildLibrary(items: SavedAnalysis[]): Subject[] {
  const by = new Map<string, SavedAnalysis[]>();
  for (const a of items) {
    const k = subjectKey(a.result.meta.subject) || a.result.id;
    by.set(k, [...(by.get(k) ?? []), a]);
  }
  const out: Subject[] = [];
  for (const [key, list] of by) {
    const versions = [...list].sort((x, y) => (y.result.created_at || "").localeCompare(x.result.created_at || ""));
    const main = versions[0];

    // 🎙️ Lectures: studio lectures (rich) first, then lecture files recognised in uploads — one entry per title.
    const seen = new Set<string>();
    const raw: Omit<ShelfLecture, "n">[] = [];
    for (const v of versions) {
      const said = (v.extras?.doctorSaid ?? []) as DoctorSaid[];
      for (const l of v.extras?.lectures ?? []) {
        const k = `s:${l.id}`;
        if (seen.has(k) || seen.has(tkey(l.notes.title))) continue;
        seen.add(k); seen.add(tkey(l.notes.title));
        raw.push({ key: k, title: l.notes.title || "محاضرة", at: l.created_at, from: v.result.id, tab: "lectures", doctor: said.filter((d) => d.quotes.some((q) => q.lectureId === l.id)).length });
      }
    }
    for (const v of versions)
      for (const f of v.result.detectedFiles ?? []) {
        if (f.kind !== "lecture") continue;
        const t = tkey(f.title || f.name);
        if (seen.has(t)) continue;
        seen.add(t);
        raw.push({ key: `f:${v.result.id}:${f.name}`, title: f.title || f.name, at: v.result.created_at, from: v.result.id, tab: "files", doctor: 0 });
      }
    const lectures = raw.sort((x, y) => (x.at || "").localeCompare(y.at || "")).map((l, i) => ({ ...l, n: i + 1 }));

    // 📝 Past exams: every solved paper from every upload, once.
    const pseen = new Set<string>();
    const papers: ShelfPaper[] = [];
    for (const v of versions)
      for (const p of v.result.examPapers ?? []) {
        const k = tkey(p.label);
        if (pseen.has(k)) continue;
        pseen.add(k);
        papers.push({ key: `${v.result.id}:${p.label}`, label: p.label, questions: p.questions.length, solved: p.questions.filter((q) => !!q.answer).length, from: v.result.id });
      }

    const yearOf = (l: string) => Number(/(?:19|20)\d\d/.exec(l)?.[0] ?? 0);
    papers.sort((x, y) => yearOf(y.label) - yearOf(x.label));

    // 📄 Everything else (book, notes, solutions…).
    const fseen = new Set<string>();
    const files: ShelfFile[] = [];
    for (const v of versions)
      for (const f of v.result.detectedFiles ?? []) {
        if (f.kind === "lecture" || f.kind === "past_exam") continue;
        const k = tkey(f.name);
        if (fseen.has(k)) continue;
        fseen.add(k);
        files.push({ key: `${v.result.id}:${f.name}`, title: f.title || f.name, kind: f.kind, from: v.result.id });
      }

    const bank = marksBank(main);
    const dates = versions.map((v) => v.examDate).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).map((d) => daysUntil(d));
    const future = dates.filter((d) => d >= 0);
    const days = future.length ? Math.min(...future) : dates.length ? -1 : null;
    const goal = goalOf(main);
    const gap = Math.max(0, (goal ?? 75) - bank.now);
    const priority = days === -1 ? -1 : (gap + 1) / (days === null ? 30 : Math.max(1, days));
    out.push({ key, name: main.result.meta.subject, main, versions, lectures, papers, files, now: bank.now, goal, days: days === -1 ? null : days, priority });
  }
  // Today's priority first; finished exams last.
  return out.sort((a, b) => b.priority - a.priority);
}

/** The current version of every subject (newest per subject) — what lists, plans and progress should show. */
export function currentVersions(items: SavedAnalysis[]): SavedAnalysis[] {
  const ids = new Set(buildLibrary(items).map((s) => s.main.result.id));
  return items.filter((a) => ids.has(a.result.id));
}

/** The subject an upload named `name` belongs to, if the student already has it. */
export function existingSubject(items: SavedAnalysis[], name: string): Subject | null {
  const k = subjectKey(name);
  if (!k) return null;
  return buildLibrary(items).find((s) => s.key === k) ?? null;
}

/** Tells the analysis what the subject already covers, so a new lecture/exam extends it instead of replacing it. */
export function priorHints(prev: SavedAnalysis, hints: string): string {
  const names = prev.result.topics.map((t) => t.name);
  if (!names.length) return hints;
  const head = "PREVIOUSLY UPLOADED for this same subject (keep these lessons in the analysis, merge the new files into them, and add any new lessons): ";
  const room = 3900 - hints.length - head.length;
  if (room < 200) return hints;
  let list = "";
  for (const n of names) {
    if (list.length + n.length + 2 > room) break;
    list += (list ? "; " : "") + n;
  }
  return `${hints ? `${hints}\n\n` : ""}${head}${list}`;
}

const nameKey = (s: string) => tkey(s);

/**
 * The student's progress moves to the new version: mastery (matched by lesson name), doctor's emphasis,
 * lectures, goal, question bank, grades, reviews and the exam date. Nothing they did is lost.
 */
export function carryOver(prev: SavedAnalysis, next: SavedAnalysis): SavedAnalysis {
  const idByName = new Map(next.result.topics.map((t) => [nameKey(t.name), t.id]));
  const remap = (oldId: string | null | undefined): string | null => {
    if (!oldId) return null;
    const t = prev.result.topics.find((x) => x.id === oldId);
    return t ? idByName.get(nameKey(t.name)) ?? null : null;
  };
  const mastery: SavedAnalysis["mastery"] = { ...next.mastery };
  for (const [id, m] of Object.entries(prev.mastery)) {
    const to = remap(id);
    if (to && mastery[to] === undefined) mastery[to] = m;
  }
  const pe = prev.extras ?? {};
  const ne = next.extras ?? {};
  const lectures = [...(ne.lectures ?? []), ...(pe.lectures ?? []).filter((l) => !(ne.lectures ?? []).some((x) => x.id === l.id))];
  const doctorSaid = [...(ne.doctorSaid ?? []), ...(pe.doctorSaid ?? []).filter((d) => !(ne.doctorSaid ?? []).some((x) => x.key === d.key)).map((d) => ({ ...d, topicId: remap(d.topicId) }))];
  return {
    ...next,
    mastery,
    srs: { ...(prev.srs ?? {}), ...(next.srs ?? {}) },
    examDate: next.examDate || prev.examDate,
    extras: { ...pe, ...ne, goal: ne.goal ?? pe.goal, lectures, doctorSaid },
  };
}

/** Lesson count of a result, for «X درس» labels. */
export const lessonsOf = (r: AnalysisResult) => r.topics.length;
