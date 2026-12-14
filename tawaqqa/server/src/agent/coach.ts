/**
 * «المدرّب على واتساب» — commands that turn the student's analysed course into decisions,
 * answered instantly from the stored analysis (no AI call, no quota):
 *
 *   جاهزيتي / أنا فين      → estimated readiness today, the next step, days left
 *   مواضيع                 → numbered topics with chance of appearing and the student's rating
 *   قوي 2 / متوسط 2 / ضعيف 2 → rate topic 2; the estimate updates on the site too
 *   عايز 75                → the fewest topics that reach 75%, in order, with minutes
 *   طوارئ 4                → an hour-by-hour plan for the next 4 hours (Cairo time)
 *   بطاقة / اعرض 3          → a flashcard, then its answer
 *   سؤال / الإجابة 4        → a mock-exam question, then its model answer
 *   ورقة                   → the last-night sheet
 *
 * The planning maths mirrors app/src/lib/route.ts (same weights, same estimates), so the
 * numbers on WhatsApp and on the site agree. Both are unit-tested.
 */
import type { AnalysisResult, RankedTopic } from "../schemas.js";
import { PRICES } from "../paymob.js";

export type Mastery = 0 | 1 | 2;
export interface CoachCourse {
  id: string;
  result: AnalysisResult;
  mastery: Record<string, Mastery>;
  examDate: string | null;
  /** The score the student set as their goal (percent), if any. */
  goal?: number | null;
  /** false = free trial: the full ranked list stays on the website's paid map (same 3 free topics as the site). */
  paid?: boolean;
  /** «⭐ الدكتور قال مهم» — emphasis moments gathered from the student's lectures (built by the app). */
  doctorSaid?: DoctorSaid[] | null;
}
export interface DoctorSaid {
  key: string;
  topicId: string | null;
  point: string;
  quotes: { quote: string; time: string; lectureId: string; title: string }[];
  count: number;
  last: string;
}

/** The doctor's emphasis worth reminding about: not yet mastered first, said most often first. */
export function emphasisPicks(course: CoachCourse, n = 5): DoctorSaid[] {
  const m = course.mastery ?? {};
  return [...(course.doctorSaid ?? [])]
    .filter((d) => d.point && d.quotes?.length)
    .sort((a, b) => Number(!!a.topicId && m[a.topicId] === 2) - Number(!!b.topicId && m[b.topicId] === 2) || b.count - a.count || b.last.localeCompare(a.last))
    .slice(0, n);
}

/* ───────── planning maths (mirror of app/src/lib/route.ts) ───────── */

export const KNOW: readonly [number, number, number] = [0.3, 0.65, 0.9];

export function weightOf(t: RankedTopic): number {
  const marks = Number.isFinite(t.signals?.marks_share) ? Math.max(0, Math.min(1, t.signals.marks_share)) : 0.5;
  return Math.max(0, t.probability) * (0.4 + 0.6 * marks);
}
const total = (topics: RankedTopic[]) => topics.reduce((s, t) => s + weightOf(t), 0);

export function expectedScore(topics: RankedTopic[], mastery: Record<string, Mastery>): number {
  const W = total(topics);
  if (W <= 0) return 0;
  return topics.reduce((s, t) => s + weightOf(t) * KNOW[mastery[t.id] ?? 0], 0) / W;
}

/** Same session sizes as the study plan (app/src/lib/plan.ts → minutesFor). */
export function minutesFor(t: RankedTopic, mastery: Mastery, kind: "learn" | "review") {
  const base = kind === "learn" ? 30 + 60 * t.probability : 15 + 15 * t.probability;
  const factor = mastery === 2 ? 0.5 : mastery === 1 ? 0.75 : 1;
  return Math.max(10, Math.round((base * factor) / 5) * 5);
}

function candidates(topics: RankedTopic[], mastery: Record<string, Mastery>, kind: "learn" | "review") {
  const W = total(topics);
  if (W <= 0) return [];
  return topics
    .filter((t) => (mastery[t.id] ?? 0) < 2)
    .map((t) => {
      const from = (mastery[t.id] ?? 0) as Mastery;
      const gain = ((weightOf(t) * (KNOW[2] - KNOW[from])) / W) * (kind === "review" ? 0.5 : 1);
      const minutes = minutesFor(t, from, kind);
      return { topic: t, from, gain, minutes, rate: gain / minutes };
    })
    .filter((c) => c.gain > 0)
    .sort((a, b) => b.rate - a.rate || b.gain - a.gain);
}

export function routeTo(topics: RankedTopic[], mastery: Record<string, Mastery>, target: number) {
  const now = expectedScore(topics, mastery);
  const steps: { topic: RankedTopic; gain: number; minutes: number; after: number }[] = [];
  let score = now;
  let minutes = 0;
  if (score < target) {
    for (const c of candidates(topics, mastery, "learn")) {
      score += c.gain;
      minutes += c.minutes;
      steps.push({ topic: c.topic, gain: c.gain, minutes: c.minutes, after: score });
      if (score >= target - 1e-9) break;
    }
  }
  return { now, target, steps, reachable: score >= target - 1e-9, minutes };
}

export function rescuePlan(topics: RankedTopic[], mastery: Record<string, Mastery>, hours: number) {
  const budget = Math.max(30, Math.round(hours * 60));
  const sheet = budget >= 60 ? 20 : 10;
  const now = expectedScore(topics, mastery);
  const blocks: { start: number; minutes: number; kind: "topic" | "break" | "sheet"; topic?: RankedTopic }[] = [];
  let t = 0;
  let sinceBreak = 0;
  let after = now;
  const chosen = new Set<string>();
  for (const c of candidates(topics, mastery, "review")) {
    if ((sinceBreak >= 50 || sinceBreak + c.minutes > 65) && sinceBreak > 0 && t + 5 + c.minutes <= budget - sheet) {
      blocks.push({ start: t, minutes: 5, kind: "break" });
      t += 5;
      sinceBreak = 0;
    }
    if (t + c.minutes > budget - sheet) continue;
    blocks.push({ start: t, minutes: c.minutes, kind: "topic", topic: c.topic });
    chosen.add(c.topic.id);
    t += c.minutes;
    sinceBreak += c.minutes;
    after += c.gain;
  }
  blocks.push({ start: t, minutes: sheet, kind: "sheet" });
  const skipped = topics.filter((x) => (mastery[x.id] ?? 0) < 2 && !chosen.has(x.id));
  return { blocks, now, after, skipped };
}

/* ───────── helpers ───────── */

const pct = (x: number) => Math.round(x * 100);
const digits = (text: string) => text.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
const LEVEL = ["ضعيف", "متوسط", "قوي"] as const;
const LEVEL_ICON = ["🔴", "🟡", "🟢"] as const;

function duration(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m} دقيقة`;
  if (!m) return h === 1 ? "ساعة" : h === 2 ? "ساعتين" : `${h} ساعات`;
  return `${h === 1 ? "ساعة" : h === 2 ? "ساعتين" : `${h} ساعات`} و${m} دقيقة`;
}

export function daysLeft(examDate: string | null, now: Date): number | null {
  if (!examDate || !/^\d{4}-\d{2}-\d{2}$/.test(examDate)) return null;
  const today = new Date(new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(now) + "T00:00:00Z");
  const exam = new Date(examDate + "T00:00:00Z");
  return Math.round((exam.getTime() - today.getTime()) / 86_400_000);
}

const cairoClock = (d: Date) =>
  new Intl.DateTimeFormat("ar-EG", { timeZone: "Africa/Cairo", hour: "numeric", minute: "2-digit" }).format(d);

/** Pick a stable-but-varied index: weak, likely topics first; rotates with the minute. */
function pickIndex<T extends { topic_id: string }>(items: T[], course: CoachCourse, now: Date): number {
  if (!items.length) return -1;
  const prob = new Map(course.result.topics.map((t) => [t.id, t.probability]));
  const ranked = items
    .map((item, i) => ({ i, w: (prob.get(item.topic_id) ?? 0.3) * (1 + (2 - (course.mastery[item.topic_id] ?? 0))) }))
    .sort((a, b) => b.w - a.w);
  const pool = ranked.slice(0, Math.max(3, Math.ceil(ranked.length / 2)));
  return pool[Math.floor(now.getTime() / 60_000) % pool.length].i;
}

/* ───────── the commands ───────── */

export interface CoachReply {
  body: string;
  /** Set when the student rated a topic: the caller saves it. */
  mastery?: Record<string, Mastery>;
  /** Next steps as tap targets (Telegram inline buttons). Ids are "cmd:<command>". */
  buttons?: { id: string; title: string }[];
  /** A multiple-choice question Telegram can show as a native quiz. */
  quiz?: { question: string; options: string[]; correct: number; explanation: string };
  /** «تحدّي»: several native quizzes in a row (Telegram). */
  quizzes?: { question: string; options: string[]; correct: number; explanation: string }[];
}

const cmd = (command: string, title: string) => ({ id: `cmd:${command}`, title });
/** Same free allowance as the website map (app/src/lib/paywall.ts). */
export const FREE_TOPICS = 3;
const lockLine = (more: number) => `🔒 فاضل ${more} موضوع في الخريطة الكاملة — افتحها من الموقع («اشترك» · ${PRICES.all} ج للترم كله).`;
const goalOf = (course: CoachCourse) => (course.goal && course.goal >= 30 ? Math.min(90, Math.round(course.goal)) : null);

export const COACH_HELP = [
  "🎯 «جاهزيتي» ← إنت فين دلوقتي وخطوتك الجاية",
  "📋 «مواضيع» ← كل المواضيع بنسبة احتمالها",
  "🟢 «قوي 2» أو «ضعيف 2» ← قيّم نفسك في موضوع",
  "🛣️ «طريقي» ← أقل مواضيع توصلك لهدفك («عايز 75» لرقم تاني)",
  "🚨 «طوارئ 4» ← جدول ساعة بساعة لو الامتحان قرب",
  "🃏 «بطاقة» ← سؤال سريع تراجع بيه",
  "📝 «سؤال» ← سؤال من الامتحان المتوقع",
  "🌙 «ورقة» ← ورقة ليلة الامتحان",
  "📅 «خطة» ← خطة النهارده في ساعة",
  "🏆 «تحدي» ← 5 أسئلة ورا بعض وشوف نتيجتك",
  "🔮 «توقعات» ← الأكتر احتمالًا حسب امتحاناتك القديمة",
  "⭐ «مهم» ← كل حاجة الدكتور قال عليها مهم في محاضراتك",
  "🍅 «جلسة» ← جلسة تركيز 25 دقيقة جاهزة",
  "💡 «معلومة» ← معلومة سريعة لازم تحفظها",
  "🎲 «فاجئني» ← حاجة عشوائية تذاكرها",
  "📸 صوّر امتحان أو سؤال وابعته ← أحلّه زي المصحّح",
].join("\n");

/** Is this message one of the coach commands? (Cheap check before loading the course.) */
export function isCoachCommand(message: string): boolean {
  const t = digits(message.trim());
  return /^(?:جاهزيتي|جاهزيتى|انا فين|أنا فين|وصلت لفين|وضعي|مواضيع|المواضيع|بطاقة|بطاقه|سؤال|ورقة|ورقه|ليلة الامتحان|ملخص ليلة الامتحان|طريقي|طريقى|هدفي|هدفى|خطة|خطه|خطة النهارده|خطتي|تحدي|تحدى|تحدي 5|توقعات|التوقعات|ايه اللي هييجي|إيه اللي هييجي|جلسة|جلسه|جلسة 25|جلسة تركيز|معلومة|معلومه|فاجئني|فاجئنى|مهم|المهم|الدكتور قال|الدكتور قال مهم)[؟?!. ]*$/.test(t)
    || /^(?:قوي|قوى|متوسط|ضعيف)\s+\d{1,2}$/.test(t)
    || /^(?:عايز|عاوز|هدفي|هدفى)\s+\d{2,3}\s*%?$/.test(t)
    || /^(?:طوارئ|طوارىء|طوارئ!)(?:\s+\d{1,2}(?:\s*(?:ساعة|ساعات|ساعه))?)?[!. ]*$/.test(t)
    || /^(?:اعرض|الإجابة|الاجابة|اجابة|إجابة)\s+\d{1,3}$/.test(t);
}

export function coachCommand(message: string, course: CoachCourse, now = new Date()): CoachReply | null {
  const text = digits(message.trim()).replace(/[؟?!.]+$/, "").trim();
  const r = course.result;
  const topics = r.topics;
  const subject = r.meta.subject || r.course_title;
  const mastery = course.mastery ?? {};
  const days = daysLeft(course.examDate, now);

  // جاهزيتي — "where am I now"
  if (/^(?:جاهزيتي|جاهزيتى|انا فين|أنا فين|وصلت لفين|وضعي)$/.test(text)) {
    const now_ = expectedScore(topics, mastery);
    const rated = topics.filter((t) => mastery[t.id] !== undefined).length;
    const strong = topics.filter((t) => mastery[t.id] === 2).length;
    const goal = goalOf(course);
    const target = goal ?? Math.min(90, Math.max(60, Math.ceil((pct(now_) + 15) / 5) * 5));
    const route = routeTo(topics, mastery, target / 100);
    const lines = [
      `📍 «${subject}» — إنت فين دلوقتي`,
      ``,
      `جاهزيتك المتوقعة: ${pct(now_)}% (الحد الأعلى 90%)`,
      goal ? (pct(now_) >= goal ? `🎯 هدفك ${goal}% — وصلته! 🔥` : `🎯 هدفك ${goal}% — فاضل ${goal - pct(now_)}%`) : `🎯 لسه ما حددتش هدف — حدده من الموقع.`,
      `قيّمت ${rated} من ${topics.length} موضوع · قوي في ${strong}`,
      days === null ? `📅 ميعاد الامتحان مش متحدد — حدده من الموقع عشان الخطة تتظبط.` : days < 0 ? `📅 ميعاد الامتحان عدّى — حدّث الميعاد من الموقع.` : days === 0 ? `📅 الامتحان النهارده — ابعت «ورقة» وراجعها بهدوء.` : `📅 فاضل ${days} يوم على الامتحان.`,
    ];
    if (rated === 0) lines.push(``, `👈 أول خطوة: ابعت «مواضيع» وقيّم نفسك («قوي 1» أو «ضعيف 3»)، عشان الرقم يبقى عليك إنت.`);
    else if (route.steps.length) {
      const first = route.steps[0];
      lines.push(``, `🛣️ عشان توصل ${target}%: ${route.steps.length} مواضيع في حوالي ${duration(route.minutes)}.`, `👈 ابدأ بـ «${first.topic.name}» (${duration(first.minutes)}، +${pct(first.gain)}%).`);
    } else lines.push(``, `🔥 إنت فوق ${target}%. كمّل بـ «بطاقة» و«سؤال» عشان تثبّت.`);
    if (days !== null && days >= 0 && days <= 1) lines.push(`🚨 الوقت ضيق: ابعت «طوارئ 4» لو معاك 4 ساعات.`);
    const buttons = [
      ...(rated === 0 ? [cmd("مواضيع", "📋 قيّم نفسك في المواضيع")] : route.steps.length ? [cmd(`عايز ${target}`, `🛣️ طريقي لـ ${target}%`)] : []),
      cmd("سؤال", "📝 سؤال امتحان"),
      cmd("بطاقة", "🃏 بطاقة مراجعة"),
      ...(days !== null && days >= 0 && days <= 2 ? [cmd("طوارئ 4", "🚨 خطة طوارئ")] : []),
    ];
    return { body: lines.join("\n"), buttons };
  }

  // مواضيع
  if (/^(?:مواضيع|المواضيع)$/.test(text)) {
    const shown = course.paid === false ? FREE_TOPICS : 15;
    const list = topics.slice(0, shown).map((t, i) => {
      const m = mastery[t.id];
      return `${i + 1}. ${m === undefined ? "⚪" : LEVEL_ICON[m]} ${t.name} — ${pct(t.probability)}%`;
    });
    return { body: [`📋 مواضيع «${subject}» بالترتيب الأعلى احتمالًا:`, ``, ...list, ...(course.paid === false && topics.length > shown ? [``, lockLine(topics.length - shown)] : []), ``, `قيّم نفسك: «قوي 1» · «متوسط 2» · «ضعيف 3»`].join("\n") };
  }

  // قوي 2 / متوسط 2 / ضعيف 2
  const rate = /^(قوي|قوى|متوسط|ضعيف)\s+(\d{1,2})$/.exec(text);
  if (rate) {
    const topic = topics[Number(rate[2]) - 1];
    if (!topic) return { body: `مفيش موضوع رقم ${rate[2]}. ابعت «مواضيع» تشوف الأرقام.` };
    const level: Mastery = rate[1].startsWith("قو") ? 2 : rate[1] === "متوسط" ? 1 : 0;
    const before = expectedScore(topics, mastery);
    const next = { ...mastery, [topic.id]: level };
    const after = expectedScore(topics, next);
    const diff = pct(after) - pct(before);
    return {
      mastery: next,
      body: `${LEVEL_ICON[level]} «${topic.name}» بقى ${LEVEL[level]}.\nجاهزيتك: ${pct(before)}% ← ${pct(after)}%${diff ? ` (${diff > 0 ? "+" : ""}${diff})` : ""}\nالرقم اتحدّث في الموقع كمان.`,
      buttons: [cmd("بطاقة", "🃏 بطاقة تانية"), cmd("سؤال", "📝 سؤال"), cmd("جاهزيتي", "🎯 جاهزيتي")],
    };
  }

  // عايز 75 / طريقي (→ the student's goal)
  const mine = /^(?:طريقي|طريقى|هدفي|هدفى)$/.test(text);
  const want = mine ? ["", String(goalOf(course) ?? 75)] : /^(?:عايز|عاوز|هدفي|هدفى)\s+(\d{2,3})\s*%?$/.exec(text);
  if (want) {
    const target = Math.min(90, Math.max(30, Number(want[1])));
    const route = routeTo(topics, mastery, target / 100);
    const head = Number(want[1]) > 90 ? `⚠️ أعلى رقم صادق نقدر نوعدك بيه 90% — فحسبنالك على 90.\n` : "";
    if (!route.steps.length) return { body: `${head}🔥 جاهزيتك ${pct(route.now)}% — إنت فوق ${target}% أصلًا. ثبّت بـ «بطاقة» و«سؤال».` };
    const perDay = days && days > 0 ? Math.ceil(route.minutes / days) : null;
    const lines = route.steps.slice(0, 8).map((s, i) => `${i + 1}. ${s.topic.name} — ${duration(s.minutes)} (+${pct(s.gain)}%) ← ${pct(s.after)}%`);
    return {
      body: [
        `${head}🛣️ طريقك لـ ${target}% في «${subject}»`,
        `من ${pct(route.now)}% دلوقتي · ${route.steps.length} مواضيع · ${duration(route.minutes)}${perDay ? ` · ${perDay} دقيقة في اليوم` : ""}`,
        ``,
        ...lines,
        route.steps.length > 8 ? `… و${route.steps.length - 8} مواضيع كمان في الموقع.` : "",
        route.reachable ? `` : `⚠️ حتى لو ذاكرت كل ده، التقدير هيوصل ${pct(route.steps.at(-1)!.after)}% بس. ده تقدير صادق مش وعد.`,
        `👈 ابدأ دلوقتي بالأول، ولما تخلّصه ابعت «قوي ${topics.indexOf(route.steps[0].topic) + 1}».`,
      ].join("\n").replace(/\n{3,}/g, "\n\n").trim(),
      buttons: [cmd(`قوي ${topics.indexOf(route.steps[0].topic) + 1}`, `✅ خلّصت «${route.steps[0].topic.name.slice(0, 30)}»`), cmd("سؤال", "📝 اختبرني"), cmd("بطاقة", "🃏 بطاقة")],
    };
  }

  // طوارئ 4
  const sos = /^(?:طوارئ|طوارىء)(?:\s+(\d{1,2}))?/.exec(text);
  if (sos && /^(?:طوارئ|طوارىء)/.test(text)) {
    const hours = Math.min(12, Math.max(1, Number(sos[1] ?? 4)));
    const plan = rescuePlan(topics, mastery, hours);
    const at = (min: number) => cairoClock(new Date(now.getTime() + min * 60_000));
    const lines = plan.blocks.map((b) =>
      b.kind === "topic" ? `⏰ ${at(b.start)} — ${b.topic!.name} (${b.minutes} د)`
      : b.kind === "break" ? `☕ ${at(b.start)} — استراحة 5 دقايق`
      : `🌙 ${at(b.start)} — ورقة الصفحة الواحدة (${b.minutes} د)`);
    return {
      body: [
        `🚨 وضع الطوارئ — ${duration(hours * 60)} في «${subject}»`,
        `لو مشيت على ده، التقدير يطلع من ${pct(plan.now)}% لحوالي ${pct(plan.after)}%.`,
        ``,
        ...lines,
        plan.skipped.length ? `\nسبنا ${plan.skipped.length} مواضيع عمدًا لأنهم أقل درجات في الدقيقة.` : "",
        `🫁 قبل ما تبدأ: نفس 4 ثواني، وطلّعه في 6. إنت مش محتاج تذاكر كل حاجة — محتاج تذاكر الصح.`,
      ].join("\n"),
      buttons: [2, 4, 6, 8].filter((h) => h !== hours).map((h) => cmd(`طوارئ ${h}`, `⏱️ معايا ${h} ساعات`)),
    };
  }

  // بطاقة
  const cards = r.flashcards ?? [];
  if (/^(?:بطاقة|بطاقه)$/.test(text)) {
    if (!cards.length) return { body: "المادة دي مفيهاش بطاقات لسه. افتح تبويب «بطاقات» في الموقع." };
    const i = pickIndex(cards, course, now);
    return { body: `🃏 بطاقة ${i + 1} من ${cards.length}\n\n${cards[i].front}\n\nفكّر في الإجابة من دماغك الأول 🧠، وبعدين ابعت «اعرض ${i + 1}».`, buttons: [cmd(`اعرض ${i + 1}`, "👀 اعرض الإجابة")] };
  }
  const show = /^اعرض\s+(\d{1,3})$/.exec(text);
  if (show) {
    const card = cards[Number(show[1]) - 1];
    if (!card) return { body: `مفيش بطاقة رقم ${show[1]}. ابعت «بطاقة» تاخد واحدة جديدة.` };
    const t = "topic_id" in card ? topics.findIndex((x) => x.id === (card as { topic_id?: string }).topic_id) + 1 : 0;
    const rateButtons = t > 0 ? [cmd(`قوي ${t}`, "✅ عرفتها"), cmd(`متوسط ${t}`, "🤔 نص نص"), cmd(`ضعيف ${t}`, "❌ ما عرفتهاش")] : [];
    return { body: `✅ الإجابة:\n${card.back}\n\nجاوبتها صح؟${t > 0 ? " قيّم نفسك والجاهزية تتحدّث:" : " ابعت «بطاقة» للي بعدها."}`, buttons: [...rateButtons, cmd("بطاقة", "🃏 البطاقة اللي بعدها")] };
  }

  // سؤال
  const qs = r.mock_exam?.questions ?? [];
  if (/^سؤال$/.test(text)) {
    if (!qs.length) return { body: "مفيش امتحان متوقع للمادة دي. افتح تبويب «امتحان تجريبي» في الموقع." };
    // MCQ first: a native quiz the student answers with one tap. Essay questions only when there are no MCQs.
    const isMcq = (x: (typeof qs)[number]) => !!x.options && x.options.length >= 2 && x.options.length <= 10 && x.correct_option !== null && x.correct_option >= 0 && x.correct_option < x.options.length;
    const mcqIdx = qs.map((x, k) => ({ x, k })).filter(({ x }) => isMcq(x));
    const i = mcqIdx.length ? mcqIdx[pickIndex(mcqIdx.map(({ x }) => x), course, now)].k : pickIndex(qs, course, now);
    const q = qs[i];
    const opts = q.options?.length ? "\n" + q.options.map((o, k) => `${k + 1}. ${o}`).join("\n") : "";
    const mcq = q.options && q.options.length >= 2 && q.options.length <= 10 && q.correct_option !== null && q.correct_option >= 0 && q.correct_option < q.options.length;
    return {
      body: `📝 سؤال تدريب ${i + 1} (${q.marks} درجة) · 🧪 من مادتك، مش سؤال وزارة\n\n${q.prompt}${opts}\n\nحلّه على ورقة أو في دماغك، وبعدين ابعت «الإجابة ${i + 1}».`,
      quiz: mcq ? { question: q.prompt, options: q.options!, correct: q.correct_option!, explanation: q.model_answer } : undefined,
      buttons: mcq ? [cmd("سؤال", "📝 سؤال تاني"), cmd("جاهزيتي", "🎯 جاهزيتي")] : [cmd(`الإجابة ${i + 1}`, "✅ وريني الإجابة")],
    };
  }
  const ans = /^(?:الإجابة|الاجابة|اجابة|إجابة)\s+(\d{1,3})$/.exec(text);
  if (ans) {
    const q = qs[Number(ans[1]) - 1];
    if (!q) return { body: `مفيش سؤال رقم ${ans[1]}. ابعت «سؤال» تاخد واحد جديد.` };
    const right = q.correct_option !== null && q.options?.[q.correct_option] ? `الاختيار الصح: ${q.correct_option + 1}. ${q.options[q.correct_option]}\n` : "";
    return { body: `✅ ${right}الإجابة النموذجية:\n${q.model_answer}\n\nابعت «سؤال» للي بعده.`, buttons: [cmd("سؤال", "📝 سؤال تاني"), cmd("بطاقة", "🃏 بطاقة")] };
  }

  // ورقة
  if (/^(?:ورقة|ورقه|ليلة الامتحان|ملخص ليلة الامتحان)$/.test(text)) {
    const bullets = r.last_night_summary ?? [];
    if (!bullets.length) return { body: "الورقة مش جاهزة للمادة دي. افتحها من تبويب «ليلة الامتحان»." };
    return { body: [`🌙 ورقة ليلة الامتحان — «${subject}»`, ``, ...bullets.slice(0, 12).map((b) => `• ${b}`), ``, `مفيش جديد النهارده. راجع دول بهدوء ونام كويس 💙`].join("\n") };
  }
  // خطة النهارده — about an hour: the best-value topics, then a check.
  if (/^(?:خطة|خطه|خطة النهارده|خطتي)$/.test(text)) {
    const picks: { t: RankedTopic; min: number }[] = [];
    let used = 0;
    for (const c of candidates(topics, mastery, "learn")) {
      const min = Math.min(c.minutes, 30);
      if (used + min > 60 && picks.length) break;
      picks.push({ t: c.topic, min });
      used += min;
      if (picks.length === 3) break;
    }
    if (!picks.length) return { body: `🔥 إنت قوي في كل مواضيع «${subject}». النهارده: «تحدي» و«ورقة» بس.`, buttons: [cmd("تحدي", "🏆 تحدّي 5 أسئلة")] };
    const lines = picks.map((p, i) => `${["1️⃣", "2️⃣", "3️⃣"][i]} ${p.t.name} — ${p.min} دقيقة (احتماله ${pct(p.t.probability)}%)`);
    return {
      body: [`📅 خطتك النهارده في «${subject}» — ${duration(used + 10)}`, ``, ...lines, `✅ ${10} دقايق: تحدّي سريع تقيس بيه نفسك`, ``, days !== null && days > 0 ? `📆 فاضل ${days} يوم — يوم ورا يوم بتفرق.` : `💪 ابدأ بالأول دلوقتي، ولما تخلّصه دوس الزرار.`].join("\n"),
      buttons: [...picks.map((p) => cmd(`قوي ${topics.indexOf(p.t) + 1}`, `✅ خلّصت «${p.t.name.slice(0, 28)}»`)), cmd("تحدي", "🏆 التحدّي")],
    };
  }

  // تحدّي — five native quizzes in a row.
  const mcqs = (r.mock_exam?.questions ?? []).filter((q) => q.options && q.options.length >= 2 && q.options.length <= 10 && q.correct_option !== null && q.correct_option >= 0 && q.correct_option < q.options.length);
  if (/^(?:تحدي|تحدى|تحدي 5)$/.test(text)) {
    if (!mcqs.length) return { body: "مفيش أسئلة اختيارات في المادة دي لسه. جرّب «سؤال» أو «بطاقة»." };
    const start = Math.floor(now.getTime() / 60_000) % mcqs.length;
    const five = Array.from({ length: Math.min(5, mcqs.length) }, (_, k) => mcqs[(start + k) % mcqs.length]);
    return {
      body: `🏆 تحدّي ${five.length} أسئلة في «${subject}»!\n🧪 أسئلة تدريب من مادتك — مش أسئلة وزارة ولا امتحانات سابقة.\nجاوب بسرعة ومن غير ما تبص في الكتاب — تيليجرام هيقولك صح ولا غلط على طول، والشرح جوه 💡.`,
      quizzes: five.map((q) => ({ question: q.prompt, options: q.options!, correct: q.correct_option!, explanation: q.model_answer })),
      buttons: [cmd("تحدي", "🔁 تحدّي جديد"), cmd("جاهزيتي", "🎯 جاهزيتي")],
    };
  }

  // توقعات — what's most likely to come up.
  if (/^(?:توقعات|التوقعات|ايه اللي هييجي|إيه اللي هييجي)$/.test(text)) {
    const top = topics.slice(0, course.paid === false ? FREE_TOPICS : 5);
    const fire = (p: number) => (p >= 0.75 ? "🔥🔥🔥" : p >= 0.5 ? "🔥🔥" : "🔥");
    const lines = top.map((t, i) => `${i + 1}. ${fire(t.probability)} ${t.name} — ${pct(t.probability)}%${t.times_asked ? ` · اتسأل ${t.times_asked}${t.exams_seen ? ` من ${t.exams_seen}` : ""} مرة` : ""}${mastery[t.id] === 2 ? " ✅" : ""}`);
    const weakTop = top.find((t) => (mastery[t.id] ?? 0) < 2);
    return {
      body: [`🔮 الأكتر احتمالًا في «${subject}» (من الامتحانات اللي فاتت — مش ضمان)`, ``, ...lines, ...(course.paid === false && topics.length > top.length ? [``, lockLine(topics.length - top.length)] : []), ``, `دي احتمالات من تحليل موادك وامتحاناتك القديمة — مش ضمان.`, weakTop ? `👈 أهم حاجة تقفلها: «${weakTop.name}».` : `🔥 قفلت أهم 5 مواضيع — برافو!`].join("\n"),
      buttons: weakTop ? [cmd("جلسة", `🍅 ذاكره دلوقتي`), cmd("سؤال", "📝 سؤال عليه")] : [cmd("تحدي", "🏆 تحدّي")],
    };
  }

  // مهم — everything the doctor stressed in the uploaded lectures, with his own words.
  if (/^(?:مهم|المهم|الدكتور قال|الدكتور قال مهم)$/.test(text)) {
    const picks = emphasisPicks(course, 5);
    if (!picks.length)
      return { body: `⭐ لسه مفيش «مهم» من الدكتور في «${subject}».

ارفع محاضرة (تسجيل صوت أو PDF أو صور الشيت) من «🎙️ استوديو المحاضرة» في الموقع، وأنا أطلّعلك كل مرة قال فيها «مهم» أو «هييجي في الامتحان» 👌`, buttons: [cmd("توقعات", "🔮 إيه اللي هييجي؟")] };
    const lines = picks.map((d, i) => {
      const q = d.quotes[0];
      const t = d.topicId ? topics.find((x) => x.id === d.topicId) : undefined;
      return `${i + 1}) ${d.point}${d.count > 1 ? ` — قالها ${d.count} مرات 🔥` : ""}${t && mastery[t.id] === 2 ? " ✅" : ""}
   «${q.quote.slice(0, 120)}»
   🎙️ ${q.title.slice(0, 40)}${q.time ? ` · ${q.time}` : ""}`;
    });
    const first = picks.find((d) => d.topicId && mastery[d.topicId] !== 2 && topics.some((x) => x.id === d.topicId));
    const n = first ? topics.findIndex((x) => x.id === first.topicId) + 1 : 0;
    return {
      body: [`⭐ الدكتور قال مهم — «${subject}»`, ``, ...lines, ``, `💡 الحاجات دي الدكتور بنفسه شاورلك عليها — راجعها قبل أي حاجة تانية.`].join("\n"),
      buttons: [cmd("سؤال", "📝 اختبرني"), ...(n ? [cmd(`قوي ${n}`, "✅ فاهم أول واحدة"), cmd(`ضعيف ${n}`, "😕 محتاج أراجعها")] : []), cmd("جلسة", "🍅 ذاكر دلوقتي")],
    };
  }

  // جلسة 25 — a ready Pomodoro on the best topic to study now.
  if (/^(?:جلسة|جلسه|جلسة 25|جلسة تركيز)$/.test(text)) {
    const c = candidates(topics, mastery, "learn")[0];
    const t = c?.topic ?? topics[0];
    if (!t) return { body: "مفيش مواضيع في المادة دي." };
    const n = topics.indexOf(t) + 1;
    const end = cairoClock(new Date(now.getTime() + 25 * 60_000));
    return {
      body: [
        `🍅 جلسة تركيز 25 دقيقة — من دلوقتي لحد ${end}`,
        `📌 الموضوع: «${t.name}» (احتماله ${pct(t.probability)}%)`,
        ``,
        `⏱️ 0–12 د: اقرا الموضوع من موادك وطلّع أهم 3 أفكار.`,
        `⏱️ 12–20 د: اقفل الكتاب واكتبهم من دماغك.`,
        `⏱️ 20–25 د: سؤال وبطاقة عليه (الزراير تحت).`,
        ``,
        `📵 الموبايل على الصامت، ومية جنبك. بعد الجلسة 5 دقايق راحة ☕`,
      ].join("\n"),
      buttons: [cmd("سؤال", "📝 سؤال على الموضوع"), cmd("بطاقة", "🃏 بطاقة"), cmd(`قوي ${n}`, "✅ خلّصت الجلسة وفهمته"), cmd(`ضعيف ${n}`, "😕 لسه محتاج أراجعه")],
    };
  }

  // معلومة — one line to remember, rotating.
  if (/^(?:معلومة|معلومه)$/.test(text)) {
    const bullets = r.last_night_summary ?? [];
    if (!bullets.length) return { body: "مفيش معلومات سريعة للمادة دي لسه. جرّب «بطاقة»." };
    const i = Math.floor(now.getTime() / 60_000) % bullets.length;
    return { body: `💡 معلومة ${i + 1} من ${bullets.length} — «${subject}»\n\n${bullets[i]}\n\nقولها بصوت عالي مرتين — كده بتثبت 🧠`, buttons: [cmd("معلومة", "💡 معلومة تانية"), cmd("بطاقة", "🃏 بطاقة")] };
  }

  // فاجئني — something random to study.
  if (/^(?:فاجئني|فاجئنى)$/.test(text)) {
    const pool = ["سؤال", "بطاقة", "معلومة", "توقعات"];
    return coachCommand(pool[Math.floor(now.getTime() / 1000) % pool.length], course, now);
  }
  return null;
}
