/**
 * «مسارات كاملة» — complete study workflows. Each one strings the subject's tools together in the
 * right order (explain → check → practise → remember …), remembers where the student stopped, and
 * moves them to the next tool when a step is done.
 */
export type FlowTab = "route" | "map" | "papers" | "exam" | "plan" | "tutor" | "qbank" | "cards" | "summary";

export interface FlowStep { tab: FlowTab; icon: string; ar: [title: string, what: string]; en: [title: string, what: string] }
export interface Workflow { id: string; icon: string; ar: [string, string]; en: [string, string]; minutes: number; /** When in the term it fits. */ when: [string, string]; steps: FlowStep[] }

const S = {
  map: { tab: "map", icon: "🎯", ar: ["شوف الأهم", "ابدأ بالمواضيع اللي احتمالها عالي (🔥) — دي اللي هتذاكرها."], en: ["See what matters", "Start with the high-chance topics (🔥)."] },
  tutor: { tab: "tutor", icon: "💡", ar: ["افهم الدرس", "اطلب من المدرّس يشرحلك أهم موضوع بأمثلة من موادك، واسأله لحد ما تفهم."], en: ["Understand it", "Ask the tutor to explain the top topic with examples from your files."] },
  teach: { tab: "tutor", icon: "🎓", ar: ["اشرحه إنت", "اكتب الدرس بكلامك واطلب «صحّحلي» — هيقولك ناقصك إيه."], en: ["Teach it back", "Explain it in your words and ask to be corrected."] },
  qbank: { tab: "qbank", icon: "✍️", ar: ["اتدرّب", "حل أسئلة على نفس الموضوع، والتصحيح فوري بالشرح."], en: ["Practise", "Answer questions on the same topic, marked instantly."] },
  cards: { tab: "cards", icon: "🃏", ar: ["ثبّت المعلومة", "راجع البطاقات وقيّم نفسك بصراحة — هترجعلك قبل ما تنساها."], en: ["Lock it in", "Review the cards and rate yourself honestly."] },
  exam: { tab: "exam", icon: "📝", ar: ["امتحن نفسك", "امتحان تجريبي بأسلوب الممتحن — اعرف مستواك الحقيقي."], en: ["Test yourself", "A mock in the examiner's style — see your real level."] },
  route: { tab: "route", icon: "🛣️", ar: ["طريقك لهدفك", "شوف أقل مواضيع توصلك لهدفك، وعلّم اللي خلصته."], en: ["Route to your goal", "The fewest topics that reach your goal."] },
  plan: { tab: "plan", icon: "📅", ar: ["خطتك يوم بيوم", "حط ميعاد الامتحان وخلّي الجدول يتظبط لوحده."], en: ["Day-by-day plan", "Set the exam date and let the schedule build itself."] },
  papers: { tab: "papers", icon: "🧾", ar: ["حل امتحاناتك القديمة", "حل كل سؤال الأول، وبعدين اعرض الحل النموذجي وقيّم نفسك."], en: ["Solve past papers", "Try each question, then reveal the model answer."] },
  summary: { tab: "summary", icon: "🌙", ar: ["ورقة المراجعة", "اقرا ورقة ليلة الامتحان — كل المهم في صفحة."], en: ["Revision sheet", "Read the night-before sheet."] },
} satisfies Record<string, FlowStep>;

/**
 * Listed in the order a term actually runs: learn each lesson → keep reviewing → aim at the goal a
 * month out → the last week → the night before. The one that fits the exam date gets a badge but
 * stays in its place, so the list never jumps around.
 */
export const WORKFLOWS: Workflow[] = [
  { id: "lesson", icon: "🧠", minutes: 45, when: ["أول الترم", "Early term"], ar: ["ذاكر درس من الصفر", "تفهم ← تشرح ← تتدرّب ← تثبّت"], en: ["Master a lesson", "Understand → explain → practise → lock in"], steps: [S.map, S.tutor, S.teach, S.qbank, S.cards] },
  { id: "review", icon: "🔁", minutes: 20, when: ["كل يوم", "Every day"], ar: ["مراجعة سريعة ذكية", "رجّع اللي بتنساه"], en: ["Smart quick review", "Bring back what you forget"], steps: [S.cards, S.qbank, S.teach] },
  { id: "goal", icon: "🏆", minutes: 40, when: ["قبل الامتحان بشهر", "A month out"], ar: ["أوصل لهدفي بأقل مجهود", "أقل مواضيع، أعلى درجة"], en: ["Reach my goal, least effort", "Fewest topics, highest score"], steps: [S.route, S.tutor, S.qbank, S.papers, S.exam] },
  { id: "week", icon: "🎯", minutes: 60, when: ["آخر أسبوع", "Last week"], ar: ["جاهز للامتحان في أسبوع", "خطة كاملة لحد يوم الامتحان"], en: ["Exam-ready in a week", "A full plan up to exam day"], steps: [S.map, S.plan, S.tutor, S.qbank, S.papers, S.exam, S.summary] },
  { id: "night", icon: "🚨", minutes: 30, when: ["ليلة الامتحان", "Night before"], ar: ["ليلة الامتحان", "أهم حاجة بس، في أقل وقت"], en: ["Night before the exam", "Only what matters, fast"], steps: [S.map, S.summary, S.papers, S.cards] },
];

/** A workflow's steps for this subject — the past-papers step only when papers were uploaded. */
export function flowSteps(id: string, hasPapers: boolean): FlowStep[] {
  const w = WORKFLOWS.find((x) => x.id === id);
  return w ? w.steps.filter((s) => hasPapers || s.tab !== "papers") : [];
}

export interface FlowState { id: string; step: number; done: number[]; started: string }
const key = (analysisId: string) => `tawaqqa.flow.v1:${analysisId}`;

export function loadFlow(analysisId: string): FlowState | null {
  try {
    const s = JSON.parse(localStorage.getItem(key(analysisId)) ?? "null") as FlowState | null;
    return s && WORKFLOWS.some((w) => w.id === s.id) ? s : null;
  } catch {
    return null;
  }
}
export function saveFlow(analysisId: string, s: FlowState | null) {
  try {
    if (s) localStorage.setItem(key(analysisId), JSON.stringify(s));
    else localStorage.removeItem(key(analysisId));
  } catch { /* private mode */ }
}

export const startFlow = (id: string, today = new Date()): FlowState => ({ id, step: 0, done: [], started: today.toISOString().slice(0, 10) });

/** Marks the current step done and moves on. Returns null-step (= finished) past the last step. */
export function advance(s: FlowState, total: number): FlowState & { finished: boolean } {
  const done = s.done.includes(s.step) ? s.done : [...s.done, s.step];
  const next = s.step + 1;
  return { ...s, done, step: Math.min(next, total - 1), finished: next >= total };
}

/** The workflow that fits now, following the term: lesson → goal (a month out) → week → night. */
export function suggestFlow(daysLeft: number | null): string {
  if (daysLeft === null || daysLeft < 0) return "lesson";
  if (daysLeft <= 1) return "night";
  if (daysLeft <= 10) return "week";
  if (daysLeft <= 35) return "goal";
  return "lesson";
}
