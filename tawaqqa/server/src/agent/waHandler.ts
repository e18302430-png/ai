/**
 * What happens to one inbound WhatsApp message. All side effects go through `Deps` so the flow is
 * unit-tested with fakes; production deps (Postgres + Cloud API) are built in waDeps().
 */
import { officialPapersText } from "../knowledge/officialPapers.js";
import { inExamBlackout } from "../limits.js";
import { allow } from "../guard.js";
import { studyCommand } from "./studyCommands.js";
import { COACH_HELP, coachCommand, isCoachCommand, type CoachCourse, type Mastery } from "./coach.js";
import * as cloud from "../cloud.js";
import { academicTurn, listCourses, type Course, type TurnResult } from "./orchestrator.js";
import { downloadTgFile } from "./telegram.js";
import { solveExamUpload } from "../engine.js";
import { tutorContext } from "../tutor.js";
import { QUICK, understand } from "./intent.js";
import { careReply } from "./care.js";
import type { SolvedUploadT } from "../schemas.js";
import { extractCode, hashCode, isOptIn, isOptOut, sendWhatsApp, type Inbound, type OutMsg } from "./whatsapp.js";

export interface Link { user_id: string; phone: string; opted_out_at: string | null; active_analysis: string | null }
export interface Deps {
  claimEvent(id: string, phone: string, kind: string): Promise<boolean>; // false = already processed
  linkByPhone(phone: string): Promise<Link | null>;
  redeemCode(codeHash: string): Promise<string | null>; // → user id, marks used; null if invalid/expired/used
  /** Brute-force guard: false after too many wrong codes from this chat/phone (5 per hour). */
  allowCodeTry?(from: string): Promise<boolean>;
  phoneTakenByOther(phone: string, uid: string): Promise<boolean>;
  saveLink(uid: string, phone: string): Promise<void>;
  patchLink(uid: string, patch: Partial<{ opted_out_at: string | null; last_inbound_at: string; active_analysis: string | null }>): Promise<void>;
  canStudy?(uid: string): Promise<boolean>;
  latestBook?(uid: string): Promise<{ id: string; name: string; status: string; done: number; total: number } | null>;
  courses(uid: string): Promise<Course[]>;
  /** The analysed course with the student's self-ratings (for the coach commands). */
  course?(uid: string, id: string): Promise<CoachCourse | null>;
  saveMastery?(uid: string, id: string, mastery: Record<string, Mastery>): Promise<void>;
  turn(uid: string, text: string, analysisId: string | null, providerId: string): Promise<TurnResult>;
  send(to: string, m: OutMsg): Promise<string>;
  logOut(id: string, phone: string, uid: string | null, status: string, error?: string): Promise<void>;
  siteUrl: string;
  /** Telegram: solve a photographed / PDF exam the student sent. Returns the reply parts. */
  solveMedia?(uid: string, file: { id: string; mime: string; size: number }, note: string, analysisId: string | null): Promise<string>;
  /** Which app this conversation is on — only changes the wording. Default: WhatsApp. */
  channel?: "whatsapp" | "telegram";
}

const appName = (d: Deps) => (d.channel === "telegram" ? "تيليجرام" : "واتساب");
const linkPath = (d: Deps) => `الإعدادات ← اربط توقّع ب${appName(d)}`;

const TG_WELCOME = [
  "✅ اتربطنا! أهلًا بيك في توقّع على تيليجرام 🎉",
  "",
  "أنا مدرّسك في جيبك — كل حاجة من موادك إنت:",
  "☀️ كل صباح: جاهزيتك وخطة يومك",
  "📅 «خطة النهارده» ← ساعة مذاكرة مترتّبة",
  "🏆 «تحدّي 5 أسئلة» ← واعرف نتيجتك فورًا",
  "🔮 «توقعات» ← أكتر المواضيع احتمالًا حسب الامتحانات القديمة",
  "🍅 «جلسة تركيز 25» ← جلسة جاهزة خطوة بخطوة",
  "📸 صوّر أي امتحان وابعته ← أحلّه سؤال سؤال زي المصحّح",
  "💬 واسألني في أي درس بكلامك وأنا أشرحلك",
  "",
  "👇 القائمة تحت الشات. ابدأ بـ «📚 موادي» عشان تختار المادة.",
].join("\n");
const HELP = (site: string, app = "واتساب") =>
  `أهلًا بيك في توقّع 👋\nأنا مدرّبك على ${app}. اسألني أي سؤال في مادتك وأنا أرد من موادك إنت.\n\n${COACH_HELP}\n\n• «مواد» ← تختار المادة\n• «نماذج» ← النماذج الرسمية من موقع الوزارة\n• «كويز» ← تكمّل اختبارك المفتوح\n• «الكتاب خلص؟» ← تتابع آخر كتاب\n• «إيقاف» ← توقف رسايلنا\n\nعشان أعرف موادك لازم ترفع موادك الأول على ${site}`;

function split(text: string, max = 3800): string[] {
  const out: string[] = [];
  let rest = text;
  while (rest.length > max) {
    const cut = Math.max(rest.lastIndexOf("\n", max), rest.lastIndexOf(" ", max), max * 0.6);
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut).trimStart();
  }
  return [...out, rest].filter(Boolean);
}

async function reply(d: Deps, to: string, uid: string | null, m: OutMsg) {
  try {
    const id = await d.send(to, m);
    await d.logOut(`out:${id}`, to, uid, "sent");
  } catch (e) {
    await d.logOut(`out:err:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`, to, uid, "failed", String((e as Error).message).slice(0, 300));
  }
}

const courseList = (courses: Course[]): OutMsg =>
  courses.length <= 3
    ? { kind: "buttons", body: "عايز تذاكر أنهي مادة؟", buttons: courses.map((c) => ({ id: `course:${c.id}`, title: c.subject })) }
    : { kind: "list", body: "عايز تذاكر أنهي مادة؟", button: "اختار المادة", rows: courses.slice(0, 10).map((c) => ({ id: `course:${c.id}`, title: c.subject })) };

export async function handleInbound(d: Deps, m: Inbound): Promise<string> {
  if (!(await d.claimEvent(m.id, m.from, m.type))) return "duplicate";

  // 1) Linking: the student sends the one-time code shown on the website.
  const code = extractCode(m.text);
  if (code) {
    if (d.allowCodeTry && !(await d.allowCodeTry(m.from))) {
      await reply(d, m.from, null, { kind: "text", body: "محاولات كتير بكود غلط 🔒 استنى ساعة، أو اعمل كود جديد من الموقع ودوس على اللينك مباشرة." });
      return "code_locked";
    }
    const uid = await d.redeemCode(hashCode(code));
    if (!uid) {
      await reply(d, m.from, null, { kind: "text", body: `الكود ده غلط أو انتهى ⏳ اعمل كود جديد من «${linkPath(d)}» في الموقع.` });
      return "bad_code";
    }
    if (await d.phoneTakenByOther(m.from, uid)) {
      await reply(d, m.from, null, { kind: "text", body: d.channel === "telegram" ? "حساب التيليجرام ده مربوط بحساب تاني في توقّع. لو ده حسابك، كلّم الدعم." : "الرقم ده مربوط بحساب تاني في توقّع. لو ده رقمك، كلّم الدعم." });
      return "phone_taken";
    }
    await d.saveLink(uid, m.from);
    await reply(d, m.from, uid, { kind: "text", body: d.channel === "telegram" ? TG_WELCOME : `✅ اتربط ${appName(d)} بحسابك في توقّع!\nدلوقتي تقدر تسألني في أي مادة حللتها، والمحادثة هتلاقيها كمان في الموقع.\nابعت «مواد» عشان تختار المادة.`, menu: true });
    return "linked";
  }

  // 2) Only verified, linked numbers can reach academic data.
  const link = await d.linkByPhone(m.from);
  if (!link) {
    await reply(d, m.from, null, { kind: "text", body: d.channel === "telegram"
      ? `أهلًا 👋 عشان أرد عليك من موادك، اربط حسابك الأول:\nادخل ${d.siteUrl} ← «${linkPath(d)}» ← دوس «افتح تيليجرام واربط»، وهترجع هنا متربط لوحدك.`
      : `أهلًا 👋 عشان أرد عليك من موادك، اربط رقمك الأول:\nادخل ${d.siteUrl} ← «${linkPath(d)}» وابعتلي الكود اللي هيظهرلك.` });
    return "unlinked";
  }
  await d.patchLink(link.user_id, { last_inbound_at: new Date().toISOString() });

  if (isOptOut(m.text)) {
    await d.patchLink(link.user_id, { opted_out_at: new Date().toISOString() });
    await reply(d, m.from, link.user_id, { kind: "text", body: `تمام، وقفنا أي رسايل من توقّع على ${appName(d)}. لو حبيت ترجع ابعت «ابدأ».` });
    return "opted_out";
  }
  if (isOptIn(m.text) || link.opted_out_at) {
    if (isOptIn(m.text)) {
      await d.patchLink(link.user_id, { opted_out_at: null });
      await reply(d, m.from, link.user_id, { kind: "text", body: "أهلًا بيك تاني 💙 اسألني في أي مادة.", menu: true });
      return "opted_in";
    }
    return "ignored_opted_out";
  }

  // Ch.23: safety first, then «أنا غبي / مش هلحق» → one small warm step. No AI, no quota.
  const care = m.type === "text" ? careReply(m.text ?? "", { followUp: !!link.active_analysis }) : null;
  if (care) {
    await reply(d, m.from, link.user_id, { kind: "text", body: care.text });
    return care.kind === "safety" ? "care_safety" : "care_frustrated";
  }
  if (d.canStudy && !await d.canStudy(link.user_id)) {
    await reply(d, m.from, link.user_id, { kind: "text", body: "افتح حسابك في توقّع لمراجعة حالة الدخول." });
    return "account_unavailable";
  }

  // 3) Course selection.
  if (m.replyId?.startsWith("course:")) {
    const id = m.replyId.slice(7);
    const courses = await d.courses(link.user_id);
    const choice = courses.find((course) => course.id === id);
    if (!choice) {
      await reply(d, m.from, link.user_id, courses.length ? courseList(courses) : { kind: "text", body: HELP(d.siteUrl, appName(d)), menu: true });
      return "choose_course";
    }
    await d.patchLink(link.user_id, { active_analysis: id });
    await reply(d, m.from, link.user_id, { kind: "text", body: `تمام ✅ بقينا في «${choice.subject}». اسأل أي سؤال.` });
    return "course_set";
  }
  // WAHA uses numbered text choices so course selection works on every WAHA engine.
  if (/^\s*\d{1,2}\s*$/.test(m.text)) {
    const courses = await d.courses(link.user_id);
    const selected = courses[Number(m.text.trim()) - 1];
    if (selected) {
      await d.patchLink(link.user_id, { active_analysis: selected.id });
      await reply(d, m.from, link.user_id, { kind: "text", body: `تمام ✅ بقينا في «${selected.subject}». اسأل أي سؤال.` });
      return "course_set";
    }
  }
  if (/^\s*(مواد|المواد|مادة|courses?)\s*$/i.test(m.text)) {
    const cs = await d.courses(link.user_id);
    await reply(d, m.from, link.user_id, cs.length ? courseList(cs) : { kind: "text", body: HELP(d.siteUrl, appName(d)), menu: true });
    return "courses";
  }
  // «نماذج»: the Ministry's official sample-paper pages (link-only, no AI). Then a photo of a paper is solved below.
  if (/^\s*(نماذج|النماذج|نموذج|النماذج الاسترشادية|models?)\s*$/i.test(m.text)) {
    await reply(d, m.from, link.user_id, { kind: "text", body: officialPapersText() });
    return "official_papers";
  }
  if (/^\s*(مساعدة|help|\?)\s*$/i.test(m.text)) {
    await reply(d, m.from, link.user_id, { kind: "text", body: HELP(d.siteUrl, appName(d)), menu: true });
    return "help";
  }
  const media = (m as Inbound & { file?: { id: string; mime: string; size: number } }).file;
  if (media && d.solveMedia && (m.type === "image" || m.type === "document")) {
    if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(media.mime)) {
      await reply(d, m.from, link.user_id, { kind: "text", body: "ابعتلي الامتحان كصورة 📸 أو ملف PDF، وأنا أحلّه سؤال سؤال." });
      return "media_unsupported";
    }
    if (media.size > 19 * 1024 * 1024) {
      await reply(d, m.from, link.user_id, { kind: "text", body: "الملف أكبر من 20 ميجا 😅 صوّر الصفحات صور، أو ارفعه من الموقع." });
      return "media_too_big";
    }
    await reply(d, m.from, link.user_id, { kind: "text", body: "📥 استلمت! بحلّ كل سؤال زي المصحّح بالظبط… ⏳ (دقيقة تقريبًا)" });
    const body = await d.solveMedia(link.user_id, media, m.text, link.active_analysis);
    for (const part of split(body)) await reply(d, m.from, link.user_id, { kind: "text", body: part });
    return "media_solved";
  }
  if (m.type !== "text" && m.type !== "interactive" && m.type !== "button") {
    await reply(d, m.from, link.user_id, { kind: "text", body: `استلمت 👍 تحليل الصور والملفات والفويس من ${appName(d)} جاي قريب. دلوقتي ارفعها من الموقع، واسألني هنا كتابة.` });
    return "media_not_yet";
  }
  if (!m.text.trim()) return "empty";

  if (d.latestBook && /^(?:هو\s+)?(?:الكتاب خلص|خلص الكتاب|حالة (?:الكتاب|كتابي)|كتابي خلص)[؟?!.\s]*$/.test(m.text.trim())) {
    let body: string;
    try {
      const book = await d.latestBook(link.user_id);
      if (!book) body = "لسه مفيش طلب تحليل كتاب كامل في حسابك. اختار «أذاكر من كتاب PDF» من دليل البداية.";
      else {
        const url = new URL(d.siteUrl);
        url.searchParams.set("book", book.id);
        const status = book.status === "done" ? "خريطة الفصول جاهزة. افتحها للمراجعة."
          : book.status === "running" ? `اتحلّل ${book.done} من ${book.total} أجزاء. افتح المهمة عشان تكمّل من مكانك.`
          : "التحليل وقف. افتح الكتاب وراجع الملف قبل ما تعيد المحاولة.";
        body = `آخر كتاب عندك «${book.name}». ${status}\n${url.toString()}`;
      }
    } catch { body = "تعذّر جلب حالة الكتاب دلوقتي. جرّب تاني أو افتح مسار مذاكرتك في الرئيسية."; }
    await reply(d, m.from, link.user_id, { kind: "text", body });
    return "book_status";
  }
  if (link.active_analysis && /(?:غيّر|غير|بدّل|بدل|حوّل|حول|نذاكر)\s+(?:المادة|مادة|إلى|الى|لـ?)?/.test(m.text)) {
    const courses = await d.courses(link.user_id);
    if (courses.length) {
      await reply(d, m.from, link.user_id, courseList(courses));
      return "choose_course";
    }
  }

  if (inExamBlackout() || !allow("wa-study:" + link.user_id, 60)) {
    await reply(d, m.from, link.user_id, { kind: "text", body: "المذاكرة مش متاحة دلوقتي. جرّب تاني بعد شوية." });
    return "study_paused";
  }
  // Understand plain words first («اعملي خطة», «معايا ساعتين», «أنا اللي هعمل الخطة», «شكرًا»…):
  // instant, free, and it still works when the AI is busy.
  const meant = isCoachCommand(m.text) ? null : understand(m.text, d.siteUrl);
  if (meant?.kind === "reply") {
    const tg = d.channel === "telegram";
    await reply(d, m.from, link.user_id, tg && meant.buttons?.length ? { kind: "buttons", body: meant.body, buttons: meant.buttons } : { kind: "text", body: meant.body, menu: meant.menu });
    return "understood";
  }
  if (meant?.kind === "coach") m = { ...m, text: meant.cmd };
  // The coach: instant answers from the analysed course (no AI call, no quota).
  if (d.course && isCoachCommand(m.text)) {
    let courseId = link.active_analysis && !link.active_analysis.startsWith("subj:") ? link.active_analysis : null;
    if (!courseId) {
      const courses = await d.courses(link.user_id);
      if (!courses.length) {
        await reply(d, m.from, link.user_id, { kind: "text", body: `لسه مفيش مواد محللة في حسابك. ارفع كتابك أو مذكراتك على ${d.siteUrl} وأنا أبدأ معاك من هنا.` });
        return "coach_no_material";
      }
      if (courses.length > 1) {
        await reply(d, m.from, link.user_id, courseList(courses));
        return "choose_course";
      }
      courseId = courses[0].id;
      await d.patchLink(link.user_id, { active_analysis: courseId });
    }
    let body: string;
    try {
      const course = await d.course(link.user_id, courseId);
      const out = course ? coachCommand(m.text, course) : null;
      if (!course) body = "المادة دي مش موجودة تاني. ابعت «مواد» واختار من جديد.";
      else if (!out) body = HELP(d.siteUrl, appName(d));
      else {
        body = out.body;
        if (out.mastery && d.saveMastery) await d.saveMastery(link.user_id, courseId, out.mastery);
        // Telegram: native quiz and tap-to-continue buttons instead of «ابعت …».
        if (d.channel === "telegram") {
          if (out.quizzes?.length) {
            await reply(d, m.from, link.user_id, { kind: "text", body: out.body });
            for (const [k, q] of out.quizzes.entries()) {
              const lastOne = k === out.quizzes.length - 1;
              await reply(d, m.from, link.user_id, { kind: "quiz", body: "", ...q, question: `(${k + 1}/${out.quizzes.length}) ${q.question}`, buttons: lastOne ? out.buttons : undefined });
            }
            return "coach";
          }
          if (out.quiz) {
            await reply(d, m.from, link.user_id, { kind: "quiz", body: out.body.split("\n\n")[0], ...out.quiz, buttons: out.buttons });
            return "coach";
          }
          if (out.buttons?.length) {
            const parts = split(body.replace(/\n*(?:ابعت|وبعدين ابعت)[^\n]*$/u, "").trim());
            for (const part of parts.slice(0, -1)) await reply(d, m.from, link.user_id, { kind: "text", body: part });
            await reply(d, m.from, link.user_id, { kind: "buttons", body: parts.at(-1) ?? body, buttons: out.buttons });
            return "coach";
          }
        }
      }
    } catch { body = "تعذّر فتح المادة دلوقتي. جرّب تاني بعد شوية."; }
    for (const part of split(body)) await reply(d, m.from, link.user_id, { kind: "text", body: part });
    return "coach";
  }

  let command: string | null;
  try { command = await studyCommand(link.user_id, m.text, d.siteUrl); }
  catch { command = "تعذّر فتح سجل المذاكرة دلوقتي. ابعت الطلب تاني بعد شوية."; }
  if (command) {
    await reply(d, m.from, link.user_id, { kind: "text", body: command });
    return "study_command";
  }

  // 4) The one academic brain.
  const r = await d.turn(link.user_id, m.text, link.active_analysis, m.id);
  if (r.ok) {
    if (r.analysisId && r.analysisId !== link.active_analysis) await d.patchLink(link.user_id, { active_analysis: r.analysisId });
    for (const part of split(r.reply)) await reply(d, m.from, link.user_id, { kind: "text", body: part });
    return "answered";
  }
  const msg: Record<string, string> = {
    exam_blackout: "المدرّس واقف مؤقتًا وقت الامتحانات الرسمية. بالتوفيق يا بطل 💙",
    rate_limited: "استنى شوية وابعت تاني 🙏",
    quota_exceeded: `خلص رصيد الأسئلة النهارده. المشتركين بياخدوا 15 سؤال في اليوم — اشترك من ${d.siteUrl}`,
    no_material: `لسه مفيش مواد محللة في حسابك. حلّل أول مادة على ${d.siteUrl} وبعدها اسألني هنا.`,
    not_found: "المادة دي مش موجودة تاني. ابعت «مواد» واختار من جديد.",
    ai_error: "المدرّس اتأخر في الرد المرة دي 🙏 ابعت سؤالك تاني بشكل أقصر، أو جرّب «📝 اختبرني بسؤال» من القائمة.",
  };
  if (r.error === "choose_course" && r.courses?.length) await reply(d, m.from, link.user_id, courseList(r.courses));
  else if ((r.error === "ai_error" || !msg[r.error]) && d.channel === "telegram")
    // The AI didn't answer: never a dead end — offer what works without it, from the student's own course.
    await reply(d, m.from, link.user_id, { kind: "buttons", body: "المدرّس مزحوم ثانية 🙏 ابعت سؤالك تاني كمان شوية، ولحد ما يرد اختار حاجة من دول — بتشتغل على طول من مادتك:", buttons: QUICK });
  else await reply(d, m.from, link.user_id, { kind: "text", body: msg[r.error] ?? msg.ai_error });
  return r.error;
}

/* ───────── production deps (Postgres + Cloud API) ───────── */
/** A linked student may study on Telegram/WhatsApp: a finished profile (phone OR place), not suspended. */
export function canStudyProfile(p: { whatsapp?: string | null; track?: string | null; status?: string } | null): boolean {
  return !!p && !!(p.whatsapp || p.track) && p.status !== "suspended";
}

export function waDeps(siteUrl: string, sender: (to: string, message: OutMsg) => Promise<string> = sendWhatsApp): Deps {
  const db = cloud.admin!;
  return {
    siteUrl,
    async claimEvent(id, phone, kind) {
      const { error } = await db.from("whatsapp_events").insert({ id, direction: "in", phone, kind });
      if (!error) return true;
      if (/duplicate key/i.test(error.message)) return false;
      throw new Error(error.message);
    },
    async linkByPhone(phone) {
      const { data } = await db.from("whatsapp_links").select("user_id,phone,opted_out_at,active_analysis").eq("phone", phone).maybeSingle();
      return (data as Link) ?? null;
    },
    allowCodeTry: (from) => cloud.rateHit(`linkcode:${from}`, 3600, 5),
    async redeemCode(h) {
      const { data } = await db.from("whatsapp_link_codes").update({ used_at: new Date().toISOString() }).eq("code_hash", h).is("used_at", null).gt("expires_at", new Date().toISOString()).select("user_id").maybeSingle();
      return (data as { user_id: string } | null)?.user_id ?? null;
    },
    async phoneTakenByOther(phone, uid) {
      const { data } = await db.from("whatsapp_links").select("user_id").eq("phone", phone).neq("user_id", uid).maybeSingle();
      return !!data;
    },
    async saveLink(uid, phone) {
      const { error } = await db.from("whatsapp_links").upsert({ user_id: uid, phone, verified_at: new Date().toISOString(), opted_out_at: null }, { onConflict: "user_id" });
      if (error) throw new Error(error.message);
      cloud.logActivity(uid, "whatsapp_linked", { phone: `…${phone.slice(-4)}` });
    },
    async patchLink(uid, patch) {
      await db.from("whatsapp_links").update(patch).eq("user_id", uid);
    },
    async canStudy(uid) {
      const profile = await cloud.profileOf(uid);
      // A finished profile is enough: the phone has been optional since onboarding v2 (students who skipped it were
      // told «افتح حسابك» on every Telegram message even though they were signed up and linked).
      return canStudyProfile(profile);
    },
    async latestBook(uid) {
      const { data, error } = await db.from("book_jobs").select("id,name,status,parts").eq("user_id", uid)
        .order("updated_at", { ascending: false }).limit(1).maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const parts = (data.parts ?? []) as { status: string }[];
      return { id: data.id, name: data.name, status: data.status, done: parts.filter((part) => part.status === "done").length, total: parts.length };
    },
    courses: (uid) => listCourses(uid),
    async course(uid, id) {
      const { data, error } = await db.from("analyses").select("id,result,mastery,exam_date,goal:extras->goal,doctorSaid:extras->doctorSaid").eq("user_id", uid).eq("id", id).maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const goal = (data.goal as { target?: unknown } | null)?.target;
      return { id: data.id, result: data.result, mastery: data.mastery ?? {}, examDate: data.exam_date ?? null, goal: typeof goal === "number" ? goal : null, paid: await cloud.isPaid(uid), doctorSaid: Array.isArray(data.doctorSaid) ? data.doctorSaid : null } as CoachCourse;
    },
    async saveMastery(uid, id, mastery) {
      const { error } = await db.from("analyses").update({ mastery }).eq("user_id", uid).eq("id", id);
      if (error) throw error;
    },
    turn: (uid, text, analysisId, providerId) => academicTurn({ uid, channel: "whatsapp", text, analysisId, providerId }),
    send: (to, m) => sender(to, m),
    async logOut(id, phone, uid, status, error) {
      await db.from("whatsapp_events").insert({ id, direction: "out", phone, user_id: uid, kind: "text", status, error: error ?? null });
    },
  };
}

/* ───────── Telegram: same brain and commands, its own link and event tables ───────── */
export function tgDeps(siteUrl: string, sender: (to: string, message: OutMsg) => Promise<string>, username?: string): Deps {
  const db = cloud.admin!;
  const shared = waDeps(siteUrl, sender);
  return {
    ...shared,
    channel: "telegram",
    async claimEvent(id, chat, kind) {
      const { error } = await db.from("telegram_events").insert({ id, direction: "in", chat_id: chat, kind });
      if (!error) return true;
      if (/duplicate key/i.test(error.message)) return false;
      throw new Error(error.message);
    },
    async linkByPhone(chat) {
      const { data } = await db.from("telegram_links").select("user_id,chat_id,opted_out_at,active_analysis").eq("chat_id", chat).maybeSingle();
      const row = data as { user_id: string; chat_id: string; opted_out_at: string | null; active_analysis: string | null } | null;
      return row ? { user_id: row.user_id, phone: row.chat_id, opted_out_at: row.opted_out_at, active_analysis: row.active_analysis } : null;
    },
    async phoneTakenByOther(chat, uid) {
      const { data } = await db.from("telegram_links").select("user_id").eq("chat_id", chat).neq("user_id", uid).maybeSingle();
      return !!data;
    },
    async saveLink(uid, chat) {
      const { error } = await db.from("telegram_links").upsert({ user_id: uid, chat_id: chat, username: username ?? null, verified_at: new Date().toISOString(), opted_out_at: null }, { onConflict: "user_id" });
      if (error) throw new Error(error.message);
      cloud.logActivity(uid, "telegram_linked", {});
    },
    async patchLink(uid, patch) {
      await db.from("telegram_links").update(patch).eq("user_id", uid);
    },
    turn: (uid, text, analysisId, providerId) => academicTurn({ uid, channel: "telegram", text, analysisId, providerId }),
    async solveMedia(uid, file, note, analysisId) {
      // Same quota as a tutor question; refunded if nothing comes back.
      let kind: "tutor" | "tutor_daily" | null = null;
      if (await cloud.consume(uid, "tutor")) kind = "tutor";
      else if (await cloud.consume(uid, "tutor_daily")) kind = "tutor_daily";
      if (!kind) return `خلص رصيد الأسئلة النهارده 🙏 اشترك من ${siteUrl} وخد حلول بلا حدود.`;
      try {
        const buffer = await downloadTgFile(file.id);
        let context = "";
        if (analysisId && !analysisId.startsWith("subj:")) {
          const { data } = await db.from("analyses").select("result").eq("user_id", uid).eq("id", analysisId).maybeSingle();
          if (data?.result) context = tutorContext(data.result, await cloud.doctorSaidFor(uid, analysisId).catch(() => []));
        }
        const out = await solveExamUpload([{ buffer, mimetype: file.mime, originalname: "telegram" }], note, context);
        return formatSolved(out);
      } catch (e) {
        console.error("telegram solve failed", (e as Error).message);
        await cloud.refund(uid, kind);
        return "معرفتش أقرا الصورة دي كويس 😕 صوّرها تاني في نور كويس والورقة كلها في الكادر، أو ابعتها PDF. (ورجّعتلك الرصيد)";
      }
    },
    async logOut(id, chat, uid, status, error) {
      await db.from("telegram_events").insert({ id, direction: "out", chat_id: chat, user_id: uid, kind: "text", status, error: error ?? null });
    },
  };
}

/** The solved paper as chat messages: number, the question, then the answer. */
export function formatSolved(s: SolvedUploadT): string {
  if (!s.questions.length) return `🤔 مش لاقي أسئلة في الصورة دي.${s.tip ? `\n${s.tip}` : ""}\nابعتلي صورة امتحان أو سؤال واضحة وأنا أحلّه.`;
  const head = `🧾 حل الامتحان${s.subject ? ` — ${s.subject}` : ""} (${s.questions.length} ${s.questions.length === 1 ? "سؤال" : "أسئلة"})`;
  const body = s.questions.map((q) => `━━━━━━━━━━\n❓ سؤال ${q.label}: ${q.question}\n\n✅ ${q.answer}`).join("\n\n");
  return `${head}\n\n${body}${s.tip ? `\n\n💡 نصيحة: ${s.tip}` : ""}\n\n📌 دي حلول مقترحة من خبير (مش نموذج إجابة رسمي) — لو حاجة مش متأكد منها راجعها مع مدرسك. وحاول تحل الأول قبل ما تبص على الحل 💪`;
}
