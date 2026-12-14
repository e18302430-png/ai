import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { admin, cloudMode } from "./cloud.js";

/**
 * «بنك امتحانات الدفعة» — past exams shared per university / faculty / subject / professor
 * (and official ministry papers for Thanaweya). Students contribute; an admin approves
 * before anything is visible (cloud). Every approved paper makes predictions sharper for
 * the whole batch — the network effect free AI tools can't copy.
 */
/** What the file is: a past exam, a lecture (slides/sheet), the official course syllabus, or a summary. */
export type BankKind = "exam" | "lecture" | "syllabus" | "notes";
export const BANK_KINDS: BankKind[] = ["exam", "lecture", "syllabus", "notes"];

export interface BankItem {
  id: string;
  kind?: BankKind; // missing on rows from before 0006 → "exam"
  uploader_id: string | null;
  level: "thanaweya" | "university";
  university_id: string | null;
  faculty_id: string | null;
  track: string | null;
  subject: string;
  subject_key: string;
  professor: string | null;
  year: string;
  term: string | null;
  storage_path: string;
  mimetype: string;
  bytes: number;
  official: boolean;
  status: "pending" | "approved" | "rejected";
  uses: number;
  created_at: string;
}
export type PublicBankItem = Pick<BankItem, "id" | "kind" | "level" | "university_id" | "faculty_id" | "track" | "subject" | "professor" | "year" | "term" | "mimetype" | "bytes" | "official" | "uses" | "created_at">;

/** Normalise Arabic/English subject names for matching ("الفيزياء" ≈ "فيزياء", case, spaces, diacritics). */
export function subjectKey(s: string) {
  return s
    .toLowerCase()
    .replace(/[ً-ٰٟ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .replace(/^ال/, "")
    .replace(/\s+ال/g, " ")
    .replace(/[^\p{L}\p{N} ]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Bank files bigger than this are never added to an analysis automatically. */
export const AUTO_JOIN_MAX_BYTES = 6 * 1024 * 1024;

const kindOrder = (b: BankItem) => BANK_KINDS.indexOf(b.kind ?? "exam");

const toPublic = (b: BankItem): PublicBankItem => ({
  id: b.id, kind: b.kind ?? "exam", level: b.level, university_id: b.university_id, faculty_id: b.faculty_id, track: b.track, subject: b.subject,
  professor: b.professor, year: b.year, term: b.term, mimetype: b.mimetype, bytes: b.bytes, official: b.official, uses: b.uses, created_at: b.created_at,
});

/* ---------- local store (demo): files on disk, auto-approved ---------- */
const DIR = process.env.BANK_DIR || path.resolve("data/bank");
const META = path.join(DIR, "index.json");
const readLocal = (): BankItem[] => {
  try {
    return JSON.parse(fs.readFileSync(META, "utf8"));
  } catch {
    return [];
  }
};
const writeLocal = (items: BankItem[]) => {
  fs.mkdirSync(DIR, { recursive: true });
  const tmp = `${META}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(items));
  fs.renameSync(tmp, META);
};

export interface BankQuery {
  level?: string;
  university?: string;
  faculty?: string;
  subject?: string;
  track?: string;
  kind?: string;
}

export async function search(q: BankQuery): Promise<PublicBankItem[]> {
  const key = q.subject ? subjectKey(q.subject) : "";
  const match = (b: BankItem) =>
    b.status === "approved" &&
    (!q.level || b.level === q.level) &&
    (!q.university || b.university_id === q.university) &&
    (!q.faculty || b.faculty_id === q.faculty) &&
    (!q.track || !b.track || b.track === q.track) &&
    (!q.kind || (b.kind ?? "exam") === q.kind) &&
    (!key || b.subject_key.includes(key) || key.includes(b.subject_key));
  let items: BankItem[];
  if (cloudMode) {
    let query = admin!.from("exam_bank").select("*").eq("status", "approved").limit(200);
    if (q.level) query = query.eq("level", q.level);
    if (q.university) query = query.eq("university_id", q.university);
    if (q.faculty) query = query.eq("faculty_id", q.faculty);
    const { data } = await query;
    items = ((data as BankItem[]) ?? []).filter(match);
  } else items = readLocal().filter(match);
  return items
    .sort((a, b) => kindOrder(a) - kindOrder(b) || Number(b.official) - Number(a.official) || b.year.localeCompare(a.year) || b.uses - a.uses)
    .slice(0, 100)
    .map(toPublic);
}

export interface NewBankItem {
  kind?: BankKind;
  level: "thanaweya" | "university";
  university_id: string | null;
  faculty_id: string | null;
  track: string | null;
  subject: string;
  professor: string | null;
  year: string;
  term: string | null;
}

/** Cloud: the file is already in the "bank" bucket under "<uid>/". Local: we write the buffer. */
export async function contribute(uid: string, meta: NewBankItem, file: { path?: string; buffer?: Buffer; mimetype: string; bytes: number }) {
  const row = {
    ...meta,
    kind: meta.kind ?? "exam",
    subject: meta.subject.trim(),
    subject_key: subjectKey(meta.subject),
    uploader_id: uid,
    mimetype: file.mimetype,
    bytes: file.bytes,
  };
  if (cloudMode) {
    if (!file.path || !file.path.startsWith(`${uid}/`) || file.path.includes("..")) throw new Error("forbidden_path");
    const { data, error } = await admin!.from("exam_bank").insert({ ...row, storage_path: file.path, status: "pending" }).select("*").single();
    if (error) throw error;
    return { item: toPublic(data as BankItem), status: "pending" as const };
  }
  const id = randomUUID();
  const ext = file.mimetype === "application/pdf" ? "pdf" : file.mimetype.split("/")[1] || "bin";
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(path.join(DIR, `${id}.${ext}`), file.buffer!);
  const item: BankItem = { ...row, id, storage_path: `${id}.${ext}`, official: false, status: "approved", uses: 0, created_at: new Date().toISOString(), uploader_id: uid };
  writeLocal([...readLocal(), item]);
  return { item: toPublic(item), status: "approved" as const };
}

/** Fetch an approved, contributor-declared bank source with its public provenance. */
export async function fetchApprovedSource(id: string): Promise<{ item: PublicBankItem; buffer: Buffer } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  if (cloudMode) {
    const { data: raw, error } = await admin!.from("exam_bank").select("*").eq("id", id).eq("status", "approved").maybeSingle();
    if (error || !raw) return null;
    const item = raw as BankItem;
    const { data, error: downloadError } = await admin!.storage.from("bank").download(item.storage_path);
    if (downloadError || !data) return null;
    await admin!.from("exam_bank").update({ uses: item.uses + 1 }).eq("id", id).eq("status", "approved");
    return { item: toPublic(item), buffer: Buffer.from(await data.arrayBuffer()) };
  }
  const items = readLocal();
  const item = items.find((x) => x.id === id && x.status === "approved");
  if (!item) return null;
  item.uses++;
  writeLocal(items);
  return { item: toPublic(item), buffer: fs.readFileSync(path.join(DIR, item.storage_path)) };
}

/** Fetch an APPROVED paper's bytes (to add it to the student's analysis). */
export async function fetchFile(id: string): Promise<{ buffer: Buffer; mimetype: string; name: string } | null> {
  const source = await fetchApprovedSource(id);
  if (!source) return null;
  return { buffer: source.buffer, mimetype: source.item.mimetype, name: source.item.subject + "-" + source.item.year };
}

/**
 * «🔎 بحث الدفعة»: when a student analyses a subject, the approved past exams other students (or the
 * ministry) shared for the SAME subject join the analysis as extra evidence — same professor first, then
 * same faculty, same university, official papers, newest years. Years the student uploaded are skipped.
 */
export async function similarExams(q: { level: string; university: string; faculty: string; subject: string; professor: string; skipYears: string[] }, budget: { files: number; bytes: number }) {
  const out = { files: [] as { buffer: Buffer; mimetype: string; originalname: string }[], metas: [] as { kind: "past_exam"; label: string }[], used: [] as { year: string; professor: string | null; official: boolean; sameProfessor: boolean; sameFaculty: boolean }[] };
  if (!q.subject.trim() || budget.files <= 0 || budget.bytes <= 0) return out;
  const prof = subjectKey(q.professor.replace(/^(?:د|دكتور|دكتوره|أ\.?د|dr)\.?\s*/i, ""));
  const all = (await search({ level: q.level, subject: q.subject, kind: "exam" }))
    .filter((b) => (!q.university || !b.university_id || b.university_id === q.university) && /^(application\/pdf|image\/(jpeg|png|webp))$/.test(b.mimetype))
    .filter((b) => !q.skipYears.some((y) => y && b.year.includes(y)))
    // Big compilations (e.g. a whole year's sample papers) stay in the bank for students to open, but don't
    // join every analysis on their own: hundreds of pages would eat the daily free model quota.
    .filter((b) => b.bytes <= AUTO_JOIN_MAX_BYTES);
  const scored = all.map((b) => {
    const sameProfessor = !!prof && !!b.professor && (subjectKey(b.professor).includes(prof) || prof.includes(subjectKey(b.professor)));
    const sameFaculty = !!q.faculty && b.faculty_id === q.faculty;
    const score = (sameProfessor ? 8 : 0) + (sameFaculty ? 4 : 0) + (q.university && b.university_id === q.university ? 2 : 0) + (b.official ? 2 : 0) + (Number(/\d{4}/.exec(b.year)?.[0] ?? 0) / 10000);
    return { b, score, sameProfessor, sameFaculty };
  }).sort((x, y) => y.score - x.score);
  let bytes = 0;
  const seenYears = new Set<string>();
  for (const s of scored) {
    if (out.files.length >= budget.files) break;
    if (bytes + s.b.bytes > budget.bytes || seenYears.has(s.b.year + (s.b.term ?? ""))) continue;
    const src = await fetchApprovedSource(s.b.id).catch(() => null);
    if (!src) continue;
    bytes += src.buffer.length;
    seenYears.add(s.b.year + (s.b.term ?? ""));
    out.files.push({ buffer: src.buffer, mimetype: s.b.mimetype, originalname: `📚 بنك الدفعة — ${s.b.subject} ${s.b.year}${s.b.professor ? ` — ${s.b.professor}` : ""}` });
    out.metas.push({ kind: "past_exam", label: `${s.b.year}${s.b.term ? ` ${s.b.term}` : ""} bank`.slice(0, 60) });
    out.used.push({ year: s.b.year, professor: s.b.professor, official: s.b.official, sameProfessor: s.sameProfessor, sameFaculty: s.sameFaculty });
  }
  return out;
}

/**
 * «📚 شارك مع دفعتك»: the past exams a student uploaded for analysis are kept in the bank bucket and
 * queued for admin review (never public before approval). The same paper twice is skipped.
 */
export async function shareFromAnalysis(uid: string, meta: { level: "thanaweya" | "university"; university_id: string; faculty_id: string; track: string; subject: string; teacher: string }, papers: { buffer: Buffer; mimetype: string; label: string }[]): Promise<number> {
  if (!cloudMode || !meta.subject.trim()) return 0;
  const key = subjectKey(meta.subject);
  const { data: mine } = await admin!.from("exam_bank").select("bytes,year").eq("uploader_id", uid).eq("subject_key", key).limit(200);
  const seen = new Set(((mine as { bytes: number; year: string }[] | null) ?? []).map((r) => `${r.bytes}`));
  let n = 0;
  for (const p of papers.slice(0, 10)) {
    if (!/^(application\/pdf|image\/(jpeg|png|webp))$/.test(p.mimetype) || seen.has(`${p.buffer.length}`)) continue;
    seen.add(`${p.buffer.length}`);
    const ext = p.mimetype === "application/pdf" ? "pdf" : p.mimetype.split("/")[1];
    const path = `${uid}/${randomUUID()}.${ext}`;
    const { error } = await admin!.storage.from("bank").upload(path, p.buffer, { contentType: p.mimetype, upsert: false });
    if (error) { console.error("bank share upload", error.message); continue; }
    const year = /(?:19|20)\d\d/.exec(p.label)?.[0] ?? "غير محدد";
    const term = p.label.replace(/(?:19|20)\d\d/, "").trim().slice(0, 40) || null;
    try {
      await contribute(uid, { kind: "exam", level: meta.level, university_id: meta.university_id || null, faculty_id: meta.faculty_id || null, track: meta.track || null, subject: meta.subject.slice(0, 160), professor: meta.teacher.trim() || null, year, term }, { path, mimetype: p.mimetype, bytes: p.buffer.length });
      n++;
    } catch (e) {
      console.error("bank share", (e as Error).message);
      await admin!.storage.from("bank").remove([path]).catch(() => {});
    }
  }
  return n;
}

/**
 * Admin import of one public Google Drive PDF into the bank (Thanaweya sample papers). Stored under the
 * admin's folder, approved at once because an admin chose it, never flagged «رسمي» (a Drive copy is not a
 * file read from the Ministry). The same Drive file twice is skipped.
 */
export async function importDrivePdf(adminUid: string, p: { driveId: string; subject: string; label: string; year: string; buffer: Buffer }): Promise<{ id: string; skipped: boolean }> {
  if (!cloudMode) throw new Error("cloud_only");
  const storagePath = `${adminUid}/drive-${p.driveId}.pdf`;
  const { data: had } = await admin!.from("exam_bank").select("id").eq("storage_path", storagePath).maybeSingle();
  if (had) return { id: (had as { id: string }).id, skipped: true };
  const { error: upErr } = await admin!.storage.from("bank").upload(storagePath, p.buffer, { contentType: "application/pdf", upsert: true });
  if (upErr) throw new Error(`storage: ${upErr.message}`);
  const row = {
    kind: "exam" as const, level: "thanaweya" as const, university_id: null, faculty_id: null, track: null,
    subject: p.subject, subject_key: subjectKey(p.subject), professor: p.label.slice(0, 160), year: p.year, term: "نموذج استرشادي",
    uploader_id: adminUid, mimetype: "application/pdf", bytes: p.buffer.length, storage_path: storagePath, status: "approved", official: false,
  };
  const { data, error } = await admin!.from("exam_bank").insert(row).select("id").single();
  if (error) { await admin!.storage.from("bank").remove([storagePath]).catch(() => {}); throw error; }
  return { id: (data as { id: string }).id, skipped: false };
}

/** Above this a file can't go back through a serverless response (~4.5 MB cap), so it's handed out as a signed link. */
export const DIRECT_MAX_BYTES = 4 * 1024 * 1024;

/** A 10-minute signed link for a big APPROVED bank file (cloud only); null = serve it directly as before. */
export async function bigFileLink(id: string): Promise<string | null> {
  if (!cloudMode || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data: raw } = await admin!.from("exam_bank").select("storage_path,bytes,uses,status").eq("id", id).eq("status", "approved").maybeSingle();
  const item = raw as { storage_path: string; bytes: number; uses: number } | null;
  if (!item || item.bytes <= DIRECT_MAX_BYTES) return null;
  const { data, error } = await admin!.storage.from("bank").createSignedUrl(item.storage_path, 600);
  if (error || !data?.signedUrl) return null;
  await admin!.from("exam_bank").update({ uses: item.uses + 1 }).eq("id", id).eq("status", "approved");
  return data.signedUrl;
}
