/**
 * «عقل واحد، بابين» — the ONE academic brain behind the website tutor and WhatsApp.
 * Every channel goes through academicTurn(): same guards (blackout, rate limit, quota), same course
 * resolution, same grounded tutor, same conversation history in Postgres.
 */
import * as cloud from "../cloud.js";
import { BOT_GUIDE } from "./intent.js";
import { allow } from "../guard.js";
import { inExamBlackout } from "../limits.js";
import * as quota from "../quota.js";
import { tutorContext } from "../tutor.js";
import { generalLabel, generalLearn, tutorAnswer, AnalysisError, SHARIA_RE } from "../engine.js";
import type { TutorStyle } from "../prompts.js";
import type { AnalysisResult } from "../schemas.js";
import { append, conversationFor, history, type Channel } from "./store.js";
import { getLearningProfile, normalizeLearningKey } from "../learning.js";

export type TurnError = "exam_blackout" | "rate_limited" | "quota_exceeded" | "no_material" | "choose_course" | "not_found" | "ai_error";
export interface Course { id: string; subject: string }
export interface TurnInput {
  uid: string;
  channel: Channel;
  text: string;
  analysisId?: string | null;
  /** Local mode only: the device-stored analysis context. */
  localContext?: string;
  lang?: "ar" | "en" | "mixed";
  style?: TutorStyle;
  providerId?: string | null;
  /** Zero-upload: the subject/lesson the student picked (no analysis). */
  subject?: string;
  lesson?: string;
  curriculumKey?: string;
  subjectKey?: string;
  /** Client-held history (used only when the server store is unavailable). */
  history?: { role: "user" | "assistant"; content: string }[];
}
export type TurnResult =
  | { ok: true; reply: string; conversationId: string; analysisId: string | null; course?: Course; general?: boolean }
  | { ok: false; error: TurnError; courses?: Course[]; message?: string };

/** Human-readable stage from the encoded profile place (uni|… / school|thanaweya|g3:sci / school|azhar|…). */
export function stageFromPlace(place: string | null | undefined): string {
  const p = (place ?? "").split("|");
  if (p[0] === "uni") return `Egyptian university student (faculty: ${p[3] ?? "?"}, year ${p[4] ?? "?"})`;
  if (p[0] === "school" && p[1] === "azhar") return `Al-Azhar secondary student (${p[2] ?? ""})`;
  if (p[0] === "school") return /^bac/.test(p[2] ?? "") ? `Egyptian Baccalaureate student (${p[2]})` : `Egyptian Thanaweya Amma student (${p[2] ?? ""})`;
  return "Egyptian student";
}

export async function listCourses(uid: string): Promise<Course[]> {
  if (!cloud.cloudMode) return [];
  const { data } = await cloud.admin!.from("analyses").select("id,subject").eq("user_id", uid).order("created_at", { ascending: false }).limit(30);
  return ((data as Course[]) ?? []).filter((c) => !c.id.startsWith("sample-"));
}

/** Pick the course a message is about: explicit id → only course → subject named in the text → ask. */
export function resolveCourse(courses: Course[], text: string, explicit?: string | null): { course?: Course; ambiguous?: boolean } {
  if (explicit) return { course: courses.find((c) => c.id === explicit) };
  if (courses.length === 1) return { course: courses[0] };
  const t = text.toLowerCase();
  const named = courses.filter((c) => c.subject && c.subject.split(/[\s—\-–(),]+/).some((w) => w.length >= 3 && t.includes(w.toLowerCase())));
  if (named.length === 1) return { course: named[0] };
  return { ambiguous: courses.length > 1 };
}

const charge = async (uid: string, kind: "tutor" | "tutor_daily") => (cloud.cloudMode ? cloud.consume(uid, kind) : quota.consume(uid, kind));
const refund = async (uid: string, kind: "tutor" | "tutor_daily") => (cloud.cloudMode ? cloud.refund(uid, kind) : quota.refund(uid, kind));

function curriculumKeyFromProfileTrack(track: string | null | undefined): string | undefined {
  const parts = (track ?? "").split("|");
  if (parts[0] === "school" && parts[1] && parts[2]) return [parts[1], parts[2]].join(":");
  if (parts[0] === "uni" && parts[2] && parts[3]) return ["university", parts[2], parts[3], "year-" + (Number(parts[4]) || 1)].join(":");
  return undefined;
}

async function learningEvidence(uid: string, subject: string, curriculumKey?: string, subjectKey?: string): Promise<string> {
  if (!cloud.cloudMode || !subject.trim()) return "";
  try {
    const profile = await getLearningProfile(uid);
    const wantedSubject = subjectKey?.trim() || normalizeLearningKey(subject);
    const userProfile = curriculumKey ? null : await cloud.profileOf(uid);
    const scopeKey = curriculumKey || curriculumKeyFromProfileTrack((userProfile as { track?: string } | null)?.track);
    const rows = profile.lessons.filter((item) => item.subjectKey === wantedSubject && (!scopeKey || item.curriculumKey === scopeKey));
    if (!rows.length) return "";
    return rows.slice(0, 5).map((item) =>
      `- ${item.lesson || item.subject}: ${item.accuracy}% accuracy across ${item.attempts} completed diagnostic quiz(zes); ${item.status === "focus" ? "repeated low performance; revisit gently" : item.status === "strong" ? "strong recent evidence" : item.status === "practice" ? "moderate performance; offer practice" : "early signal only; gather more evidence"}.`
    ).join("\n");
  } catch (e) {
    console.error("learning profile unavailable", (e as Error).message);
    return "";
  }
}

export async function academicTurn(input: TurnInput): Promise<TurnResult> {
  if (inExamBlackout()) return { ok: false, error: "exam_blackout" };
  if (!allow(`tutor:${input.uid}`, 60)) return { ok: false, error: "rate_limited" };

  // WhatsApp stores the last conversation target in active_analysis. General
  // conversations use a synthetic key, so they must never enter the course-ID lookup.
  if ((input.channel === "whatsapp" || input.channel === "telegram") && input.analysisId?.startsWith("subj:")) {
    const subject = input.analysisId === "subj:general" ? "" : input.analysisId.slice(5);
    return generalTurn({ ...input, subject });
  }

  // Course context
  let context = input.localContext ?? "";
  let course: Course | undefined;
  if (cloud.cloudMode) {
    const courses = await listCourses(input.uid);
    const r = resolveCourse(courses, input.text, input.analysisId);
    if (input.analysisId && !r.course) return { ok: false, error: "not_found" };
    if (!r.course && r.ambiguous) return { ok: false, error: "choose_course", courses };
    if (!r.course) return generalTurn(input); // zero-upload: help anyway, honestly labelled
    course = r.course;
    const a = (await cloud.loadAnalysis(input.uid, course.id)) as AnalysisResult | null;
    if (!a) return { ok: false, error: "not_found" };
    context = tutorContext(a, await cloud.doctorSaidFor(input.uid, course.id).catch(() => []));
    const evidence = await learningEvidence(input.uid, course.subject);
    if (evidence) context += `\n\n<student_learning_evidence>\n${evidence}\n</student_learning_evidence>`;
  }
  if (!context) return input.subject ? generalTurn(input) : { ok: false, error: "no_material" };
  if (input.channel === "whatsapp" || input.channel === "telegram") context += `\n\n${BOT_GUIDE}`;

  // Quota (shared by every channel)
  let kind: "tutor" | "tutor_daily" = "tutor";
  if (!(await charge(input.uid, "tutor"))) {
    kind = "tutor_daily";
    if (!(await charge(input.uid, "tutor_daily"))) return { ok: false, error: "quota_exceeded" };
  }

  // History is best-effort: if the conversation tables are missing (migration 0014 not run), still answer.
  let conv: Awaited<ReturnType<typeof conversationFor>> | null = null;
  let past: { role: "user" | "assistant"; content: string }[] = input.history ?? [];
  try {
    conv = await conversationFor(input.uid, course?.id ?? input.analysisId ?? null, course?.subject ?? "");
    const h = await history(conv, 10);
    if (h.length) past = h.map((m) => ({ role: m.role, content: m.content }));
  } catch (e) {
    console.error("conversation store unavailable", (e as Error).message);
  }
  try {
    const reply = await tutorAnswer(context, past, input.text, input.lang ?? "ar", input.style ?? "explain");
    if (conv) {
      try {
        await append(conv, { role: "user", channel: input.channel, content: input.text, provider_id: input.providerId ?? null });
        await append(conv, { role: "assistant", channel: input.channel, content: reply });
      } catch (e) {
        console.error("conversation append failed", (e as Error).message);
      }
    }
    return { ok: true, reply, conversationId: conv?.id ?? "", analysisId: conv?.analysis_id ?? course?.id ?? input.analysisId ?? null, course };
  } catch (e) {
    await refund(input.uid, kind);
    return { ok: false, error: "ai_error", message: e instanceof AnalysisError ? e.code : String((e as Error).message).slice(0, 120) };
  }
}

/** No material at all → the general tutor (same guards & quota), answer prefixed with an honest label. */
async function generalTurn(input: TurnInput): Promise<TurnResult> {
  const prof = cloud.cloudMode ? await cloud.profileOf(input.uid) : null;
  const subject = input.subject ?? "";
  const evidence = await learningEvidence(input.uid, subject, input.curriculumKey, input.subjectKey);
  if (SHARIA_RE.test(subject) || SHARIA_RE.test(input.text)) {
    return { ok: false, error: "no_material", message: "sharia_needs_book" };
  }
  let kind: "tutor" | "tutor_daily" = "tutor";
  if (!(await charge(input.uid, "tutor"))) {
    kind = "tutor_daily";
    if (!(await charge(input.uid, "tutor_daily"))) return { ok: false, error: "quota_exceeded" };
  }
  const key = `subj:${subject || "general"}`;
  let conv: Awaited<ReturnType<typeof conversationFor>> | null = null;
  let past = input.history ?? [];
  try {
    conv = await conversationFor(input.uid, key, subject);
    const h = await history(conv, 10);
    if (h.length) past = h.map((m) => ({ role: m.role, content: m.content }));
  } catch {
    /* store unavailable → no history */
  }
  try {
    const body = await generalLearn({ action: "ask", stage: stageFromPlace((prof as { track?: string } | null)?.track), subject: subject || "(not specified)", lesson: input.lesson ?? "", question: input.text, history: past, lang: input.lang ?? "ar", learningContext: input.channel === "whatsapp" || input.channel === "telegram" ? `${evidence ?? ""}\n\n${BOT_GUIDE}`.trim() : evidence });
    const reply = `${generalLabel(input.lang ?? "ar")}\n\n${body}`;
    if (conv) {
      await append(conv, { role: "user", channel: input.channel, content: input.text, provider_id: input.providerId ?? null }).catch(() => {});
      await append(conv, { role: "assistant", channel: input.channel, content: reply }).catch(() => {});
    }
    return { ok: true, reply, conversationId: conv?.id ?? "", analysisId: key, general: true };
  } catch (e) {
    await refund(input.uid, kind);
    return { ok: false, error: "ai_error", message: e instanceof AnalysisError ? e.code : String((e as Error).message).slice(0, 120) };
  }
}
