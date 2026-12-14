// «خطوتك الجاية» — one clear next action per subject, so the student never has to think
// "what now?". The platform walks them through a proven loop:
//   understand the map → learn today's plan → practise (Q-bank) → review cards (SRS)
//   → write & get graded → timed mock → last-night sheet
import { arCount } from "./arCount";
import { daysUntil, toISODate } from "./plan";
import { dueCards } from "./srs";
import { planFor } from "./stats";
import type { SavedAnalysis } from "./types";

export type StepTab = "map" | "exam" | "plan" | "tutor" | "qbank" | "cards" | "book" | "summary";
export interface NextStep {
  id: "lastnight" | "mock" | "cards" | "plan" | "qbank" | "weak" | "grade" | "date" | "map" | "keep";
  emoji: string;
  title: string;
  why: string;
  cta: string;
  tab: StepTab;
  /** The loop with what's done, for the little path under the card. */
  path: { label: string; done: boolean }[];
  /** Ch.21: about how long, when it counts as done, and what comes after — so the student is never lost. */
  minutes?: number;
  doneWhen?: string;
  then?: string;
}

const has = <T,>(x: T[] | undefined) => !!x && x.length > 0;

export function nextStep(a: SavedAnalysis, lang: "ar" | "en", today = new Date()): NextStep {
  const ar = lang === "ar";
  const tr = (x: string, y: string) => (ar ? x : y);
  const r = a.result;
  const days = a.examDate ? daysUntil(a.examDate, today) : null;
  const iso = toISODate(today);
  const todays = planFor(a, today).find((d) => d.date === iso)?.tasks ?? [];
  const left = todays.filter((t) => !a.done[t.id]);
  const due = dueCards(a, today).length;
  const weak = r.topics.filter((t) => a.mastery[t.id] === 0);
  const top = r.topics[0];
  const practised = has(a.extras?.qbank);
  const graded = has(a.extras?.grades);
  const mockDone = !!a.done["mock"];
  const reviewed = Object.keys(a.srs ?? {}).length > 0;
  const written = r.mock_exam.questions.some((q) => q.correct_option === null);

  const path = [
    { label: tr("الخريطة", "Map"), done: Object.keys(a.mastery).length > 0 },
    { label: tr("خطة النهارده", "Today"), done: todays.length > 0 && left.length === 0 },
    { label: tr("تدريب", "Practice"), done: practised },
    { label: tr("بطاقات", "Cards"), done: reviewed && due === 0 },
    { label: tr("تصحيح", "Graded"), done: graded },
    { label: tr("امتحان تجريبي", "Mock"), done: mockDone },
  ];
  const planMin = left.reduce((x, t) => x + t.minutes, 0);
  // Minutes come from the student's own plan / mock where they exist; the rest are rough, short sessions.
  const DETAIL: Record<NextStep["id"], [number, string, string, string, string]> = {
    lastnight: [30, "قريت الورقة كلها مرة واحدة", "نوم بدري — مفيش جديد", "You read the whole sheet once", "Sleep early — nothing new"],
    mock: [r.mock_exam.duration_minutes || 60, "سلّمت الامتحان كله بالوقت", "راجع الأسئلة اللي غلطت فيها بس", "You submit the full timed mock", "Review only the questions you missed"],
    date: [1, "الميعاد اتحفظ", "توقّع يرسملك خطة كل يوم لحد الامتحان", "The date is saved", "Tawaqqa draws a daily plan up to the exam"],
    map: [5, "قيّمت نفسك في المواضيع", "خطة النهارده تتظبط على مستواك", "You rated yourself on the topics", "Today's plan adapts to you"],
    cards: [Math.max(3, Math.ceil(due / 2)), "خلّصت البطاقات المستحقة النهارده", "كمّل خطة النهارده", "Today's due cards are done", "Continue today's plan"],
    plan: [planMin, "علّمت ✓ على كل مهام النهارده", "تدريب بأسئلة على اللي ذاكرته", "Every task for today is ticked", "Practise with questions on it"],
    qbank: [15, "جاوبت على مجموعة أسئلة كاملة", "حالة كل درس تتحدّث من إجاباتك", "You answer a full question set", "Each topic's state updates from your answers"],
    weak: [10, "جاوبت سؤال المدرّس في الآخر صح", "ارجع لخطة النهارده", "You answer the tutor's check question right", "Back to today's plan"],
    grade: [15, "صوّرت إجابة واحدة واتصحّحت", "امتحان تجريبي بالوقت", "One answer is photographed and marked", "A timed mock exam"],
    keep: [10, "حليت شوية أسئلة أو بطاقات النهارده", "بكرة توقّع يختارلك الخطوة الجاية", "You did some questions or cards today", "Tomorrow Tawaqqa picks your next step"],
  };
  const step = (s: Omit<NextStep, "path">): NextStep => {
    const d = DETAIL[s.id];
    return { ...s, path, minutes: d[0] > 0 ? d[0] : undefined, doneWhen: ar ? d[1] : d[3], then: ar ? d[2] : d[4] };
  };

  if (days !== null && days <= 1 && days >= 0)
    return step({ id: "lastnight", emoji: "🌙", tab: "summary", title: tr("ليلة الامتحان: راجع ورقة الصفحة الواحدة", "Exam eve: the one-page sheet"), why: tr("مفيش جديد النهارده — أهم النقط بالترتيب، وبعدها نوم كويس.", "Nothing new today — top points in order, then sleep."), cta: tr("افتح الورقة", "Open sheet") });
  if (days !== null && days <= 4 && days >= 0 && !mockDone)
    return step({ id: "mock", emoji: "⏱️", tab: "exam", title: tr(`امتحان تجريبي بالوقت — فاضل ${arCount(days, "day")}`, `Timed mock — ${days} days left`), why: tr("جرّب الامتحان كامل بالوقت والبابل شيت عشان تعرف وقتك بيروح فين.", "Sit the full mock with a timer to see where your time goes."), cta: tr("ابدأ", "Start") });
  if (!a.examDate)
    return step({ id: "date", emoji: "📅", tab: "plan", title: tr("حدد ميعاد الامتحان", "Set your exam date"), why: tr("الخطة اليومية والتذكيرات والعدّاد بيتظبطوا على الميعاد.", "Your daily plan and reminders depend on it."), cta: tr("حدد", "Set") });
  if (Object.keys(a.mastery).length === 0 && top)
    return step({ id: "map", emoji: "🗺️", tab: "map", title: tr(`ابدأ بـ «${top.name}»`, `Start with "${top.name}"`), why: tr(`أعلى موضوع احتمالًا (${Math.round(top.probability * 100)}%). قيّم نفسك في كل موضوع عشان الخطة تتظبط عليك.`, `Most likely topic (${Math.round(top.probability * 100)}%). Rate yourself so the plan adapts.`), cta: tr("افتح الخريطة", "Open map") });
  if (due >= 5)
    return step({ id: "cards", emoji: "🃏", tab: "cards", title: tr(`${due} بطاقة مستنياك`, `${due} cards due`), why: tr("المراجعة المتباعدة بتثبّت المعلومة قبل ما تنساها — 5 دقايق بس.", "Spaced review locks it in before you forget — 5 minutes."), cta: tr("راجع", "Review") });
  if (left.length > 0)
    return step({ id: "plan", emoji: "📚", tab: "plan", title: tr(`خطة النهارده: ${arCount(left.length, "task")}`, `Today: ${left.length} tasks`), why: tr(`حوالي ${left.reduce((s, t) => s + t.minutes, 0)} دقيقة، بالترتيب الأعلى احتمالًا.`, `About ${left.reduce((s, t) => s + t.minutes, 0)} minutes, most likely first.`), cta: tr("كمّل", "Continue") });
  if (!practised)
    return step({ id: "qbank", emoji: "🎯", tab: "qbank", title: tr("اختبر نفسك بأسئلة بأسلوب كليتك", "Practise in your faculty's style"), why: tr("بعد ما ذاكرت، التدريب على أسئلة شبه الامتحان هو اللي بيثبّت الفهم.", "Exam-style practice is what makes it stick."), cta: tr("ولّد أسئلة", "Generate") });
  if (weak.length > 0)
    return step({ id: "weak", emoji: "💪", tab: "tutor", title: tr(`قوّي «${weak[0].name}»`, `Strengthen "${weak[0].name}"`), why: tr("معلّمه ضعيف عندك. اسأل توقّع يشرحهولك أبسط ويختبرك فيه.", "Marked weak — ask the tutor to explain it simply and quiz you."), cta: tr("اسأل", "Ask") });
  if (written && !graded)
    return step({ id: "grade", emoji: "✍️", tab: "exam", title: tr("حل سؤال مقالي على ورقة وصحّحه", "Answer a written question on paper"), why: tr("الامتحان الحقيقي بالقلم — صوّر إجابتك وخد درجتك وناقصك إيه.", "The real exam is on paper — photograph it and get marked."), cta: tr("صحّحلي", "Grade me") });
  return step({ id: "keep", emoji: "🔥", tab: due > 0 ? "cards" : "qbank", title: tr("ماشي صح — كمّل تدريب", "On track — keep practising"), why: tr("كل يوم شوية أسئلة وبطاقات أحسن من ليلة الامتحان كلها.", "A little practice every day beats one all-nighter."), cta: tr("يلا", "Go") });
}
