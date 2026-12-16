import { createHash } from "node:crypto";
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
import { polishArabic } from "../arabicGuard.js";
import type { TutorStyle } from "../prompts.js";
import type { AnalysisResult } from "../schemas.js";
import { append, conversationFor, history, type Channel } from "./store.js";
import { fitHistory } from "./fitHistory.js";
import { getLearningProfile, normalizeLearningKey } from "../learning.js";
import { roomKey } from "../room.js";
import { cacheable, cacheGet, cacheKey, cachePut } from "./aiCache.js";
import { enqueue } from "./aiQueue.js";
import { lineNote } from "./aiGate.js";
import { fromMaterial, topicLessonAsk } from "./fromMaterial.js";
import { askedOn, getPack, packToBoard } from "./brainStudy.js";
import type { Stage } from "../schemas.js";
import * as brain from "./materialBrain.js";

/** Every AI failed right now (not a refusal / bad input): worth saving the question for later. */
const busyCode = (e: unknown) => !(e instanceof AnalysisError) || ["rate_limited", "upstream", "aborted", "bad_output", "internal"].includes(e.code);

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
  /** «📬» answering a saved question later: no charge (it was refunded) and never queued again. */
  free?: boolean;
}
export type TurnResult =
  | { ok: true; reply: string; conversationId: string; analysisId: string | null; course?: Course; general?: boolean; queued?: boolean; cached?: boolean; /** «🧠»: answered from the subject's memory or straight from the files */ brain?: "memory" | "files"; /** the student's files the answer drew on */ sources?: string[]; /** «🧠 المخ بيذاكر»: the studied topic's checked questions (zero AI) */ quiz?: Stage["questions"] }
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

/**
 * Ch.7 episodic memory: what happened to THIS student on this course — the questions they got wrong (the
 * mistakes notebook saved on the analysis), as «chose X, right is Y, missed N times». Pure formatter.
 */
export function mistakeEpisodes(list: unknown, topics: { id: string; name: string }[], max = 5): string {
  if (!Array.isArray(list)) return "";
  const names = new Map(topics.map((t) => [t.id, t.name]));
  type M = { topicId?: string; stem?: string; options?: string[]; correct?: number; chosen?: number; box?: number; wrongCount?: number };
  return (list as M[])
    .filter((m) => m && (m.box ?? 0) < 4 && Array.isArray(m.options) && typeof m.correct === "number" && typeof m.chosen === "number" && m.options[m.correct] !== undefined && m.options[m.chosen] !== undefined && m.correct !== m.chosen)
    .sort((a, b) => (b.wrongCount ?? 1) - (a.wrongCount ?? 1))
    .slice(0, max)
    .map((m) => `- ${names.get(m.topicId ?? "") ?? "topic"}: on «${String(m.stem ?? "").slice(0, 140)}» chose «${m.options![m.chosen!].slice(0, 80)}», right is «${m.options![m.correct!].slice(0, 80)}»${(m.wrongCount ?? 1) > 1 ? ` (missed ${m.wrongCount} times)` : ""}`)
    .join("\n");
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
  let passages: brain.Passage[] = [];
  let material: AnalysisResult | null = null; // for «📖 من ملفاتك على طول» when every AI is busy
  let personal = false; // the context carries the student's own learning evidence → never shared via the cache
  if (cloud.cloudMode) {
    const courses = await listCourses(input.uid);
    const r = resolveCourse(courses, input.text, input.analysisId);
    if (input.analysisId && !r.course) return { ok: false, error: "not_found" };
    if (!r.course && r.ambiguous) return { ok: false, error: "choose_course", courses };
    if (!r.course) return generalTurn(input); // zero-upload: help anyway, honestly labelled
    course = r.course;
    const a = (await cloud.loadAnalysis(input.uid, course.id)) as AnalysisResult | null;
    if (!a) return { ok: false, error: "not_found" };
    material = a;
    context = tutorContext(a, await cloud.doctorSaidFor(input.uid, course.id).catch(() => []));
    const evidence = await learningEvidence(input.uid, course.subject);
    if (evidence) context += `\n\n<student_learning_evidence>\n${evidence}\n</student_learning_evidence>`;
    personal = !!evidence;
    // Ch.7: their own open mistakes on this course → the tutor can fix the exact misconception.
    let episodes = "";
    try {
      const { data: mx } = await cloud.admin!.from("analyses").select("mistakes:extras->mistakes").eq("id", course.id).eq("user_id", input.uid).maybeSingle();
      episodes = mistakeEpisodes((mx as { mistakes?: unknown } | null)?.mistakes, a.topics);
    } catch { /* best-effort: the answer never waits on this */ }
    if (episodes) { context += `\n\n<student_recent_mistakes>\n${episodes}\n(When the question touches one of these, correct that exact idea gently.)\n</student_recent_mistakes>`; personal = true; }
    // «🧠 مخ المادة»: the passages of THEIR files that match the question (none before 0039: unchanged).
    passages = await brain.search(input.uid, course.id, input.text);
    context += brain.asContext(passages);
  }
  if (!context) return input.subject ? generalTurn(input) : { ok: false, error: "no_material" };
  if (input.channel === "whatsapp" || input.channel === "telegram") context += `\n\n${BOT_GUIDE}`;

  // History is best-effort: if the conversation tables are missing (migration 0014 not run), still answer.
  let conv: Awaited<ReturnType<typeof conversationFor>> | null = null;
  let past: { role: "user" | "assistant"; content: string }[] = fitHistory(input.history ?? []);
  try {
    conv = await conversationFor(input.uid, course?.id ?? input.analysisId ?? null, course?.subject ?? "");
    const h = await history(conv, 10);
    if (h.length) past = fitHistory(h.map((m) => ({ role: m.role, content: m.content })));
  } catch (e) {
    console.error("conversation store unavailable", (e as Error).message);
  }
  // «⚡ إجابات جاهزة»: a first question someone in the same batch already asked on the same subject → instant, free.
  const ck = cloud.cloudMode && course && !personal && !past.length && cacheable(input.text)
    // The material is part of the key: only students with the very same material share an answer
    // (never one student's lecture order or doctor's words to another).
    ? cacheKey("t", roomKey(((await cloud.profileOf(input.uid).catch(() => null)) as { track?: string } | null)?.track, "batch") ?? "", course.subject, input.style ?? "explain", input.lang ?? "ar", `${createHash("sha1").update(context).digest("hex").slice(0, 16)}|${input.text}`)
    : null;
  const hit = ck && !ck.startsWith("t||") ? await cacheGet(ck) : null;
  if (hit) {
    if (conv) {
      await append(conv, { role: "user", channel: input.channel, content: input.text, provider_id: input.providerId ?? null }).catch(() => {});
      await append(conv, { role: "assistant", channel: input.channel, content: hit }).catch(() => {});
    }
    return { ok: true, reply: hit, conversationId: conv?.id ?? "", analysisId: conv?.analysis_id ?? course?.id ?? input.analysisId ?? null, course, cached: true };
  }

  // «🧠 مخ المادة»: what this subject's brain already explained once is answered again from memory —
  // a whole topic («اشرحلي قانون أوم») by its saved lesson, a repeated question by its saved answer.
  // Zero tokens and no quota: the AI is needed only for what the brain has never seen.
  const style = input.style ?? "explain";
  const lng = input.lang ?? "ar";
  const sources = [...new Set(passages.map((p) => p.file).filter(Boolean))].slice(0, 3);
  // Only plain explanations are remembered: in the other modes a short reply is the student's own answer
  // (Feynman, Socratic, drill) and must be evaluated, never answered from memory.
  const brainOk = cloud.cloudMode && !!course && !personal && (style === "explain" || style === "board") && !past.length; // personal evidence → never reused
  const lessonOf = brainOk ? topicLessonAsk(material, input.text) : null;
  const lessonKey = course && lessonOf ? cacheKey("bl", course.id, lessonOf.id, style, lng) : null;
  const askKey = brainOk && course && cacheable(input.text) ? cacheKey("bq", course.id, style, lng, input.text) : null;
  // «🧠 المخ بيذاكر»: the topic was studied once after the analysis → its lesson on the smart board + its
  // checked questions, straight from the brain (any style that asks to be taught; zero AI, no quota).
  // (A pack is the topic's own lesson, nothing personal in it: served even when the tutor context is personal.)
  const packTopic = cloud.cloudMode && course && material && (style === "explain" || style === "board") ? topicLessonAsk(material, input.text) : null;
  if (packTopic && material) {
    const lessonOf = packTopic;
    const pack = await getPack(material, lessonOf, lng).catch(() => null);
    if (pack) {
      const reply = packToBoard(lessonOf, pack, lng, askedOn(material, lessonOf));
      if (conv) {
        await append(conv, { role: "user", channel: input.channel, content: input.text, provider_id: input.providerId ?? null }).catch(() => {});
        await append(conv, { role: "assistant", channel: input.channel, content: reply }).catch(() => {});
      }
      return { ok: true, reply, conversationId: conv?.id ?? "", analysisId: conv?.analysis_id ?? course?.id ?? input.analysisId ?? null, course, cached: true, brain: "memory", sources, quiz: pack.questions };
    }
  }
  for (const k of [lessonKey, askKey]) {
    const known = k ? await cacheGet(k, 180) : null;
    if (!known) continue;
    if (conv) {
      await append(conv, { role: "user", channel: input.channel, content: input.text, provider_id: input.providerId ?? null }).catch(() => {});
      await append(conv, { role: "assistant", channel: input.channel, content: known }).catch(() => {});
    }
    return { ok: true, reply: known, conversationId: conv?.id ?? "", analysisId: conv?.analysis_id ?? course?.id ?? input.analysisId ?? null, course, cached: true, brain: "memory", sources };
  }

  // Quota (shared by every channel)
  let kind: "tutor" | "tutor_daily" = "tutor";
  if (!input.free) {
    if (!(await charge(input.uid, "tutor"))) {
      kind = "tutor_daily";
      if (!(await charge(input.uid, "tutor_daily"))) {
        // Free questions used up: still answer from the student's own files (zero tokens), and say what more there is.
        const quick = offline(material, passages, input.text, input.lang ?? "ar");
        if (quick) return { ok: true, reply: `${quick}\n\n---\n${(input.lang ?? "ar") === "en" ? "🔓 For a full step-by-step explanation of anything, subscribe." : "🔓 عايز شرح كامل خطوة بخطوة لأي حاجة؟ اشترك وافتح المدرّس من غير حدود."}`, conversationId: conv?.id ?? "", analysisId: course?.id ?? input.analysisId ?? null, course };
        return { ok: false, error: "quota_exceeded" };
      }
    }
  }
  try {
    const reply = await tutorAnswer(context, past, input.text, input.lang ?? "ar", input.style ?? "explain");
    if (ck && !ck.startsWith("t||")) void cachePut(ck, reply);
    // The brain learns it: next time this topic / this question is answered from memory.
    if (lessonKey) void cachePut(lessonKey, reply);
    if (askKey) void cachePut(askKey, reply);
    if (conv) {
      try {
        await append(conv, { role: "user", channel: input.channel, content: input.text, provider_id: input.providerId ?? null });
        await append(conv, { role: "assistant", channel: input.channel, content: reply });
      } catch (e) {
        console.error("conversation append failed", (e as Error).message);
      }
    }
    return { ok: true, reply, conversationId: conv?.id ?? "", analysisId: conv?.analysis_id ?? course?.id ?? input.analysisId ?? null, course, sources };
  } catch (e) {
    if (!input.free) await refund(input.uid, kind);
    // «📬 مفيش سؤال يضيع»: saved and answered later instead of an error.
    if (!input.free && cloud.cloudMode && busyCode(e) && await enqueue(input.uid, "tutor", input.text, { channel: input.channel, analysisId: course?.id ?? input.analysisId ?? null, lang: input.lang ?? "ar", style: input.style ?? "explain", subject: input.subject, lesson: input.lesson, curriculumKey: input.curriculumKey, subjectKey: input.subjectKey }).catch(() => false)) {
      const quick = offline(material, passages, input.text, input.lang ?? "ar");
      const note = await lineNote(input.uid, input.lang ?? "ar");
      return { ok: true, reply: quick ? `${quick}\n\n---\n${note}` : note, conversationId: conv?.id ?? "", analysisId: course?.id ?? input.analysisId ?? null, course, queued: true };
    }
    // Not queued (free plan, or the queue is full): still answer from the student's own files when we can.
    const quick = offline(material, passages, input.text, input.lang ?? "ar");
    if (quick && busyCode(e)) return { ok: true, reply: quick, conversationId: conv?.id ?? "", analysisId: course?.id ?? input.analysisId ?? null, course, brain: "files", sources };
    return { ok: false, error: "ai_error", message: e instanceof AnalysisError ? e.code : "upstream" };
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
  const stage = stageFromPlace((prof as { track?: string } | null)?.track);
  const bot = input.channel === "whatsapp" || input.channel === "telegram";
  const ck = cloud.cloudMode && !evidence && !bot && !input.history?.length && cacheable(input.text) ? cacheKey("g", stage, subject, input.lesson ?? "", input.lang ?? "ar", input.text) : null;
  let kind: "tutor" | "tutor_daily" = "tutor";
  const key = `subj:${subject || "general"}`;
  let conv: Awaited<ReturnType<typeof conversationFor>> | null = null;
  let past = fitHistory(input.history ?? []);
  try {
    conv = await conversationFor(input.uid, key, subject);
    const h = await history(conv, 10);
    if (h.length) past = fitHistory(h.map((m) => ({ role: m.role, content: m.content })));
  } catch {
    /* store unavailable → no history */
  }
  const cachedReply = ck && !past.length ? await cacheGet(ck) : null;
  const hit = cachedReply ? polishArabic(cachedReply) : null; // cached before the clean-up pass existed
  if (hit) {
    if (conv) {
      await append(conv, { role: "user", channel: input.channel, content: input.text, provider_id: input.providerId ?? null }).catch(() => {});
      await append(conv, { role: "assistant", channel: input.channel, content: hit }).catch(() => {});
    }
    return { ok: true, reply: hit, conversationId: conv?.id ?? "", analysisId: key, general: true, cached: true };
  }
  if (!input.free) {
    if (!(await charge(input.uid, "tutor"))) {
      kind = "tutor_daily";
      if (!(await charge(input.uid, "tutor_daily"))) return { ok: false, error: "quota_exceeded" };
    }
  }
  try {
    const body = await generalLearn({ action: "ask", stage, subject: subject || "(not specified)", lesson: input.lesson ?? "", question: input.text, history: past, lang: input.lang ?? "ar", learningContext: input.channel === "whatsapp" || input.channel === "telegram" ? `${evidence ?? ""}\n\n${BOT_GUIDE}`.trim() : evidence });
    const reply = `${generalLabel(input.lang ?? "ar")}\n\n${body}`;
    if (ck && !past.length) void cachePut(ck, reply);
    if (conv) {
      await append(conv, { role: "user", channel: input.channel, content: input.text, provider_id: input.providerId ?? null }).catch(() => {});
      await append(conv, { role: "assistant", channel: input.channel, content: reply }).catch(() => {});
    }
    return { ok: true, reply, conversationId: conv?.id ?? "", analysisId: key, general: true };
  } catch (e) {
    if (!input.free) await refund(input.uid, kind);
    if (!input.free && cloud.cloudMode && busyCode(e) && await enqueue(input.uid, "tutor", input.text, { channel: input.channel, analysisId: bot ? key : null, lang: input.lang ?? "ar", subject: input.subject, lesson: input.lesson, curriculumKey: input.curriculumKey, subjectKey: input.subjectKey }).catch(() => false)) {
      return { ok: true, reply: await lineNote(input.uid, input.lang ?? "ar"), conversationId: conv?.id ?? "", analysisId: key, general: true, queued: true };
    }
    return { ok: false, error: "ai_error", message: e instanceof AnalysisError ? e.code : "upstream" };
  }
}

/** «📖 من ملفاتك»: the matching topics + quoted passages of the student's own files, or null. Zero tokens. */
function offline(a: AnalysisResult | null, ps: brain.Passage[], q: string, lang: string): string | null {
  const topics = a ? fromMaterial(a, q, lang) : null;
  const quotes = brain.asAnswer(ps, lang);
  if (!topics && !quotes) return null;
  return [topics, quotes].filter(Boolean).join("\n\n");
}
