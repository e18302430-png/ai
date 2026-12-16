import { lazyRetry } from "../lib/lazy";
/**
 * «ابدأ بموادك» — the student's first step, and the only way in: upload YOUR material
 * (a whole book, photos of pages, handouts and notes, past exams). Tawaqqa recognises each file,
 * asks «عايز تعمل إيه؟», then launches the workflow straight away. No sample subject, no empty start:
 * everything the platform does afterwards learns from these files.
 */
import { Suspense, useEffect, useRef, useState } from "react";
const DemoSample = lazyRetry(() => import("./DemoSample").then((m) => ({ default: m.DemoSample })));
import { goBack, useNavState } from "../lib/nav";
import { prepareDocument, type AnalyzeInput, type PendingFile } from "../lib/api";
import { officeKind, officeToTextFile } from "../lib/office";
import { FACULTIES, THANAWEYA_TRACKS, UNIVERSITIES } from "../lib/catalog";
import { AZHAR_TRACKS } from "../lib/subjects";
import { subjectKey } from "../lib/library";
import { bookPlan, classify, pagesLabel, fileKindOf, guessSubject, isPdf, pdfPages, selectionProblem, BOOK_LANES, type Material, type MaterialKind } from "../lib/materials";
import type { StudyPlace } from "../lib/studentProfile";
import { GOAL_PRESETS, PATHS, clampGoal, goalLabel, lastGoal, lastPath, makeGoal, rememberGoal, rememberPath, type StudyPath } from "../lib/goal";
import type { StudyTarget } from "../lib/types";
import { useT } from "./context";
import "./start-gate.css";
import { savedExamAt } from "../lib/hoursPlan";
import { trackVisit } from "../lib/track";
import { PriorityCard } from "./AiGateBanner";
import { PLAN } from "../lib/config";

export type StartIntent = "papers" | "explain" | "teach" | "practice" | "cards" | "summary" | "map" | "exam" | "rescue" | "route" | "plan" | "book";

const KIND_LABEL: Record<MaterialKind, [string, string, string]> = {
  book: ["📚", "كتاب كامل", "Whole book"],
  exam: ["🧾", "امتحان سابق", "Past exam"],
  lecture: ["🎓", "محاضرة", "Lecture"],
  notes: ["📝", "مذكرة / ملزمة", "Notes / handout"],
  photo: ["📸", "صورة صفحة", "Page photo"],
};

/** First choice: what to upload. Each one opens the picker; the AI still checks what every file really is. */
const QUICK: { id: "subject" | "lecture" | "exam" | "photo"; kind: MaterialKind | null; icon: string; ar: [string, string]; en: [string, string] }[] = [
  { id: "subject", kind: null, icon: "📚", ar: ["مادة كاملة", "كتاب، ملزمة أو مذكرة"], en: ["A whole subject", "Book, handout or notes"] },
  { id: "lecture", kind: "lecture", icon: "🎓", ar: ["محاضرات", "محاضرة أو أكتر — PDF أو صور"], en: ["Lectures", "One or more — PDF or photos"] },
  { id: "exam", kind: "exam", icon: "🧾", ar: ["امتحانات", "امتحان أو أكتر — وهنحلّها كلها"], en: ["Past exams", "One or more — we solve them all"] },
  { id: "photo", kind: null, icon: "📸", ar: ["صوّر صفحة", "من الكتاب أو الكشكول"], en: ["Snap a page", "From a book or notebook"] },
];
/**
 * «📚 معاك إيه؟» — the same four upload doors, worded for the student's own system (each still opens
 * the picker; the AI checks what every file really is). Plus one honest line per system.
 */
type Sys = "thanaweya" | "bac" | "azhar" | "university";
type QuickItem = (typeof QUICK)[number];
function sysOf(place: StudyPlace | null | undefined): Sys {
  if (place?.kind === "uni") return "university";
  if (place?.kind === "school" && place.system === "azhar") return "azhar";
  if (place?.kind === "school" && /^bac/.test(place.trackId)) return "bac";
  return "thanaweya";
}
const HAVE: Record<Sys, QuickItem[]> = {
  thanaweya: [
    { id: "subject", kind: null, icon: "📚", ar: ["الكتاب أو الملزمة", "كتاب الوزارة، ملزمة المدرس أو مذكرة"], en: ["Book or handout", "Ministry book, teacher's handout or notes"] },
    { id: "exam", kind: "exam", icon: "🧾", ar: ["امتحانات الوزارة القديمة", "أقوى مصدر للأسئلة اللي بتتكرر"], en: ["Past ministry exams", "The best source of repeated questions"] },
    { id: "lecture", kind: "notes", icon: "📝", ar: ["مذكرة الدرس", "اللي المدرس شرحه في الحصة"], en: ["Lesson notes", "What the teacher covered"] },
    { id: "photo", kind: null, icon: "📸", ar: ["صوّر صفحة", "صفحة واحدة تكفي عشان تبدأ"], en: ["Snap a page", "One page is enough to start"] },
  ],
  bac: [
    { id: "subject", kind: null, icon: "📚", ar: ["الكتاب أو الملزمة", "كتاب الوزارة أو ملزمة المدرس"], en: ["Book or handout", "Ministry book or handout"] },
    { id: "exam", kind: "exam", icon: "🧭", ar: ["النماذج الاسترشادية", "صوّرها وإحنا نحلّها ونشرحها سؤال سؤال"], en: ["Official sample papers", "Ministry samples and school exams"] },
    { id: "lecture", kind: "notes", icon: "📝", ar: ["مذكرة الدرس", "اللي المدرس شرحه"], en: ["Lesson notes", "What the teacher covered"] },
    { id: "photo", kind: null, icon: "📸", ar: ["صوّر صفحة", "صفحة واحدة تكفي عشان تبدأ"], en: ["Snap a page", "One page is enough to start"] },
  ],
  azhar: [
    { id: "subject", kind: "book", icon: "📖", ar: ["الكتاب المقرر", "المواد الشرعية بنشرحها منه هو بس"], en: ["The set book", "Religious subjects are taught from it only"] },
    { id: "lecture", kind: "notes", icon: "📝", ar: ["الملزمة أو المذكرة", "ملزمة الشيخ أو المدرس"], en: ["Handout or notes", "The teacher's handout"] },
    { id: "exam", kind: "exam", icon: "🧾", ar: ["امتحانات قديمة", "امتحانات الأزهر اللي فاتت"], en: ["Past exams", "Past Azhar exams"] },
    { id: "photo", kind: null, icon: "📸", ar: ["صوّر صفحة", "صفحة واحدة تكفي عشان تبدأ"], en: ["Snap a page", "One page is enough to start"] },
  ],
  university: [
    { id: "lecture", kind: "lecture", icon: "🎓", ar: ["المحاضرات والسكشن", "PDF أو صور السلايدز"], en: ["Lectures & sections", "PDF or slide photos"] },
    { id: "exam", kind: "exam", icon: "🧾", ar: ["امتحانات الدكتور القديمة", "الميدترم والفاينال اللي فاتوا"], en: ["The professor's past exams", "Past midterms and finals"] },
    { id: "subject", kind: null, icon: "📚", ar: ["مذكرة الدكتور أو المرجع", "الكتاب أو الملخص المعتمد"], en: ["The professor's notes or textbook", "Book or approved summary"] },
    { id: "photo", kind: null, icon: "📸", ar: ["صوّر صفحة", "صفحة واحدة تكفي عشان تبدأ"], en: ["Snap a page", "One page is enough to start"] },
  ],
};
const HONEST: Record<Sys, [string, string]> = {
  thanaweya: ["💡 امتحانات الوزارة القديمة هي أقوى حاجة: منها بنعرف الأسئلة اللي بتتكرر كل سنة.", "💡 Past ministry exams are the strongest source of repeated questions."],
  bac: ["💡 البكالوريا نظام جديد ولسه مفيش امتحانات قديمة ليها — فبنعتمد على الكتاب والنماذج الاسترشادية، وبنقولك ده بصراحة.", "💡 The Baccalaureate is new and has no past papers yet — we work from the book and official samples, and say so."],
  azhar: ["💡 المواد الشرعية (فقه، تفسير، حديث، توحيد) بنشرحها من الكتاب المقرر بس، بالحرف ومن غير فتاوى.", "💡 Religious subjects are taught from the set book only, word for word."],
  university: ["💡 ارفع امتحانات الدكتور ده نفسه: منها بنعرف هو بيركّز على إيه.", "💡 Upload this professor's own past exams: they show what he focuses on."],
};
const MAX_SUBJECTS = 5;

type Item = Material & { group: string; /** What the student picked (before Word→text / photo compression), for spotting duplicates. */ original?: File };
type Group = { id: string; name: string; teacher?: string };
export type AnalyzeJob = { input: AnalyzeInput; files: { name: string; kind: string; pages: number | null }[]; subject: string };

type Intent = { id: StartIntent; icon: string; ar: [string, string]; en: [string, string] };
/**
 * Four clear goals instead of eleven: the student picks one in a second, and every other tool
 * (cards, teach-back, summary, route, mock exam…) is still one tap away inside the result.
 */
const GROUPS: { ar: string; en: string; items: Intent[] }[] = [
  {
    ar: "", en: "",
    items: [
      { id: "map", icon: "🔮", ar: ["توقّعلي الامتحان", "كل درس ونسبة إنه ييجي، وامتحاناتك القديمة محلولة"], en: ["Predict my exam", "Every topic's chance, plus your past papers solved"] },
      { id: "explain", icon: "💡", ar: ["اشرحلي وذاكر معايا", "مدرّس خاص يشرح درس درس وأسئلة بعد كل درس"], en: ["Teach me and study with me", "A private tutor, lesson by lesson, with questions"] },
      { id: "plan", icon: "📅", ar: ["خطة لحد يوم الامتحان", "كل يوم تذاكر إيه، بالأهم الأول"], en: ["A plan up to exam day", "What to study each day, most important first"] },
      { id: "rescue", icon: "🚨", ar: ["الامتحان قرّب جدًا", "جدول طوارئ بأهم حاجة بس"], en: ["The exam is very close", "An emergency plan, only what matters"] },
    ],
  },
];
const INTENTS: Intent[] = GROUPS.flatMap((g) => g.items);
const BOOK_INTENTS: Intent[] = [
  { id: "book", icon: "📖", ar: ["أذاكر الكتاب فصل فصل", "خريطة الفصول، ملخص كل فصل، المصطلحات، والأسئلة المتوقعة"], en: ["Study the book chapter by chapter", "Chapter map, summaries, key terms and likely questions"] },
];

function placeInput(place: StudyPlace | null | undefined, lang: "ar" | "en"): Pick<AnalyzeInput, "level" | "track" | "universityId" | "facultyId"> {
  if (place?.kind === "uni") {
    const uni = UNIVERSITIES.find((u) => u.id === place.universityId);
    const faculty = FACULTIES.find((f) => f.id === place.facultyId);
    return { level: "university", track: uni && faculty ? `${faculty[lang]} — ${uni[lang]}` : "", universityId: place.universityId, facultyId: place.facultyId };
  }
  const track = place?.kind === "school" && place.system === "azhar"
    ? AZHAR_TRACKS.find((t) => t.id === place.trackId) ?? AZHAR_TRACKS[0]
    : THANAWEYA_TRACKS.find((t) => place?.kind === "school" && t.id === place.trackId) ?? THANAWEYA_TRACKS[0];
  return { level: "thanaweya", track: track[lang], universityId: "", facultyId: "" };
}

/**
 * «أسهل»: upload → one last screen → start. The «what do you want to do» step is skipped (the best start is
 * already picked: the map, or «إنقاذ» when the exam is close) and shown as a chip with «غيّر». The pledge is a
 * clear line above the button instead of a checkbox to find. false = the old three screens with the checkbox.
 */
export const SIMPLE_GATE = true;

export function StartGate({ name, cloud, mandatory, hidden, error, place, onAnalyze, onBook, onClose, onSkip, subjects = [], preset, onPriority }: {
  name: string;
  cloud: boolean;
  mandatory: boolean;
  /** Kept mounted (with the files) while the analysis runs, so a failure comes back here. */
  hidden?: boolean;
  error?: string | null;
  place?: StudyPlace | null;
  /** One job per subject: several subjects are analysed one after the other. */
  onAnalyze: (jobs: AnalyzeJob[], intent: StartIntent, goal: StudyTarget) => void;
  onBook: (file: File, intent: StartIntent, goal: StudyTarget) => void;
  onClose?: () => void;
  /** «مش معايا ملفات دلوقتي»: the student goes in without files (ask, a lesson by name) and uploads later. */
  onSkip?: () => void;
  /** The subjects the student already has: suggested, and an upload named like one of them joins it. */
  subjects?: string[];
  /** Opened from a subject's «➕ ضيف» — its name is filled in. */
  preset?: string;
  /** Not a subscriber: «⚡ اشترك وتقدّم» while there is a line (absent for subscribers → no card). */
  onPriority?: () => void;
}) {
  const { t, lang } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const pick = useRef<HTMLInputElement>(null);
  const cam = useRef<HTMLInputElement>(null);
  // Each step is one «رجوع» (lib/nav.ts); hidden while analysing → the back button belongs to that screen.
  const [step, setStep] = useNavState<0 | 1 | 2>(0, !hidden);
  const [items, setItems] = useState<Item[]>([]);
  const [demo, setDemo] = useState(false);
  const [groups, setGroups] = useState<Group[]>(() => [{ id: "g1", name: preset ?? "" }]);
  /** «فيزيا» typed while «الفيزياء» exists → the existing subject (its name exactly). */
  const known = (n: string) => { const k = subjectKey(n); return k ? subjects.find((x) => subjectKey(x) === k) ?? null : null; };
  const [active, setActive] = useState("g1");
  /** Where the next picked files go, and what the student said they are. */
  const pending = useRef<{ group: string; kind: MaterialKind | null }>({ group: "g1", kind: null });
  const [reading, setReading] = useState(0);
  const [fileError, setFileError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [intent, setIntent] = useState<StartIntent | null>(null);
  // «فاضلّك كام ساعة؟» from the landing/Reels: the exam time travels into the upload, never asked twice.
  const [soon] = useState(() => savedExamAt());
  const [examDate, setExamDate] = useState(() => { if (!soon) return ""; const d = new Date(soon); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; });
  const rush = !!soon && soon - Date.now() < 72 * 3_600_000;
  const [agreed, setAgreed] = useState(SIMPLE_GATE);
  const [share, setShare] = useState(false);
  // «هدفك» was chosen at sign-up: it's shown here, not asked again (only asked if it's missing).
  const [target, setTarget] = useState<number | null>(() => lastGoal()?.target ?? null);
  const [custom, setCustom] = useState(false);
  const [editGoal, setEditGoal] = useState(() => lastGoal() === null);
  const first = name.trim().split(/\s+/)[0];
  const sys = sysOf(place);
  const [path, setPath] = useState<StudyPath | null>(() => lastPath());

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (hidden) el.close();
    else if (!el.open) el.showModal();
    return () => el.close();
  }, [hidden]);
  // Where new students stop, step by step (admin «📈 النمو»).
  useEffect(() => { heading.current?.focus({ preventScroll: true }); trackVisit(`gate_${step}`); }, [step]);

  const book = items.find((m) => m.kind === "book");
  // Limits are per subject, and boxes with the same subject name become one analysis (see launch()).
  const subjectOf = (m: Material) => { const id = (m as Item).group; const g = groups.find((x) => x.id === id); return subjectKey(g?.name ?? "") || id; };
  const problem = selectionProblem(items, cloud, ar, subjectOf);
  const totalPages = items.reduce((s, m) => s + (m.pages ?? (m.kind === "photo" ? 1 : 0)), 0);
  const plan = book?.pages ? bookPlan(book.pages, book.file.size) : null;

  const openPick = (group: string, kind: MaterialKind | null = null) => { pending.current = { group, kind }; setActive(group); pick.current?.click(); };
  const openCam = (group: string) => { pending.current = { group, kind: null }; setActive(group); cam.current?.click(); };
  const newSubject = () => {
    const id = `g${Date.now()}`;
    setGroups((gs) => [...gs, { id, name: "" }]);
    return id;
  };
  const rename = (id: string, name: string) => setGroups((gs) => gs.map((g) => (g.id === id ? { ...g, name } : g)));
  const dropSubject = (id: string) => {
    setItems((xs) => xs.filter((m) => m.group !== id));
    setGroups((gs) => { const rest = gs.filter((g) => g.id !== id); if (active === id) setActive(rest[0]?.id ?? "g1"); return rest.length ? rest : [{ id: "g1", name: "" }]; });
  };

  async function add(list: FileList | File[] | null, to = pending.current) {
    if (!list) return;
    // The same file picked twice (common when re-opening the picker) is added once.
    const have = new Set(items.map((m) => fileId(m.original ?? m.file)));
    const all = Array.from(list).filter((f, i, arr) => !have.has(fileId(f)) && arr.findIndex((x) => fileId(x) === fileId(f)) === i);
    const room = Math.max(0, 40 - items.length);
    const picked = all.slice(0, room);
    const { group, kind: said } = to;
    pending.current = { group, kind: null };
    const dupes = Array.from(list).length - all.length;
    if (!picked.length) {
      setFileError(all.length > room ? tr("وصلت للحد: 40 ملف في المرة. ابدأ بيهم وضيف الباقي بعد التحليل.", "Limit reached: 40 files at a time.")
        : dupes ? tr("الملف ده متضاف قبل كده 👍", "Already added 👍") : null);
      return;
    }
    setFileError(null);
    setReading((n) => n + picked.length);
    const errors: { name: string; why: string }[] = [];
    await Promise.all(picked.map(async (raw) => {
      try {
        if (raw.size === 0) throw new Error("empty");
        const office = officeKind(raw);
        // Word / PowerPoint → the words, read on the phone (slides + the lecturer's notes).
        const file0 = office ? await officeToTextFile(raw) : raw;
        const pdf = !office && isPdf(raw);
        const pages = pdf ? await pdfPages(raw) : null;
        if (pdf && pages === null && !(await looksLikePdf(raw))) throw new Error("pdf_broken");
        const guessed = office ? (office === "pptx" ? "lecture" : "notes") : classify(raw, pages);
        // What the student tapped (lecture / exam) wins over the name guess, unless it's clearly a whole book.
        const kind: MaterialKind = said && guessed !== "book" ? said : guessed;
        // Photos are compressed on the device; PDFs go as they are, with the right type even when the phone sent none.
        const file = office ? file0 : pdf ? (raw.type === "application/pdf" ? raw : new File([raw], raw.name, { type: "application/pdf" })) : await prepareDocument(raw);
        setItems((current) => [...current, { key: crypto.randomUUID(), file, original: raw, kind, pages, group }]);
        const guess = guessSubject(raw.name);
        if (guess) setGroups((gs) => gs.map((g) => (g.id === group && !g.name ? { ...g, name: known(guess) ?? guess } : g)));
      } catch (e) {
        errors.push({ name: raw.name, why: (e as Error)?.message ?? "" });
      } finally {
        setReading((n) => n - 1);
      }
    }));
    if (errors.length) setFileError(errors.map((x) => `«${x.name.slice(0, 40)}»: ${whyText(x.why, x.name, ar)}`).join("\n"));
    else if (all.length > room) setFileError(tr(`ضفنا ${picked.length} بس — الحد 40 ملف في المرة.`, `Added ${picked.length} — the limit is 40 files at a time.`));
  }

  // ICE #5: a student who doesn't know a number yet isn't stuck here (one tap → 75%, changeable later). false → old.
  const GOAL_SKIP = true;
  const setKind = (key: string, kind: MaterialKind) => setItems((xs) => xs.map((m) => (m.key === key ? { ...m, kind } : m)));
  const remove = (key: string) => setItems((xs) => xs.filter((m) => m.key !== key));

  const filled = groups.filter((g) => items.some((m) => m.group === g.id));
  const unnamed = filled.some((g) => !g.name.trim());
  const needsDate = intent === "rescue" || intent === "plan";
  const ready = !!intent && !problem && agreed && target !== null && (intent === "book" || !unnamed) && (!needsDate || !!examDate);
  const missing = !intent ? null
    : target === null ? tr("اختار هدفك الأول — عايز تجيب كام؟", "Pick your goal first — what score are you aiming for?")
    : intent !== "book" && unnamed ? tr(filled.length > 1 ? "اكتب اسم كل مادة." : "اكتب اسم المادة.", "Name every subject.")
    : needsDate && !examDate ? tr("حدد ميعاد الامتحان عشان نعمل الجدول.", "Set the exam date so we can build the schedule.")
    : !agreed ? tr("وافق على التعهّد تحت عشان نبدأ.", "Tick the pledge below to start.")
    : null;

  function launch() {
    if (!ready || !intent || target === null) return;
    const goal = makeGoal(target);
    rememberGoal(goal);
    if (intent === "book" && book) return onBook(book.file, intent, goal);
    const hints = ar ? `هدف الطالب: ${goal.target}% في الامتحان.` : `Student's target: ${goal.target}% in the exam.`;
    // Two boxes with the same subject name (any spelling) are one subject → one analysis.
    const merged = new Map<string, { name: string; teacher: string; ids: string[] }>();
    for (const g of filled) {
      const k = subjectKey(g.name) || g.id;
      const m = merged.get(k);
      if (m) { m.ids.push(g.id); m.teacher ||= (g.teacher ?? "").trim(); } else merged.set(k, { name: known(g.name) ?? g.name.trim(), teacher: (g.teacher ?? "").trim(), ids: [g.id] });
    }
    const jobs: AnalyzeJob[] = [...merged.values()].map((g) => {
      const its = items.filter((m) => g.ids.includes(m.group));
      const files: PendingFile[] = its.map((m) => ({ key: m.key, file: m.file, kind: fileKindOf(m.kind), label: m.kind === "exam" ? (/20\d\d/.exec((m.original ?? m.file).name)?.[0] ?? "") : "" }));
      return {
        subject: g.name,
        input: { ...placeInput(place, lang), subject: g.name, teacher: g.teacher.slice(0, 120), examDate, lang, out: "auto", hints, files, shareExams: share },
        files: its.map((m) => ({ name: (m.original ?? m.file).name, kind: fileKindOf(m.kind), pages: m.pages })),
      };
    });
    onAnalyze(jobs, intent, goal);
  }

  const steps = [tr("ارفع موادك", "Upload your material"), tr("عايز تعمل إيه؟", "What do you want?"), tr("ابدأ", "Launch")];
  const pipeline = intent === "book" && plan
    ? [tr(`نقسّم ${book!.pages} صفحة لـ ${plan.ranges} أجزاء`, `Split ${book!.pages} pages into ${plan.ranges} ranges`), tr(`نقرا ${Math.min(BOOK_LANES, plan.ranges)} أجزاء مع بعض في نفس الوقت`, `Read ${Math.min(BOOK_LANES, plan.ranges)} ranges at the same time`), tr("نجمعهم في خريطة فصول واحدة", "Merge them into one chapter map"), tr("تبدأ تذاكر فصل فصل", "You start chapter by chapter")]
    : [tr("نقرا كل ملف ونفهمه", "Read and understand every file"), tr("نطلّع المواضيع ونحسب احتمال كل واحد", "Extract topics and score each one"), tr("نجهّز الشرح والأسئلة والخطة على هدفك", "Prepare explanations, questions and a plan for your goal"), intent ? tr(`نفتحلك «${[...INTENTS, ...BOOK_INTENTS].find((i) => i.id === intent)!.ar[0]}»`, `Open “${[...INTENTS, ...BOOK_INTENTS].find((i) => i.id === intent)!.en[0]}”`) : tr("نفتحلك اللي اخترته", "Open what you chose")];

  return (
    <dialog ref={dialog} className="sg" aria-labelledby="sg-title" onCancel={(e) => {
      // Esc / Android back on the dialog = one «رجوع» step (previous step, or close), never a jump out.
      e.preventDefault();
      goBack();
      // Some phones close the dialog anyway: bring it back if the gate is still meant to be open.
      setTimeout(() => { const el = dialog.current; if (el && !hidden && !el.open && el.isConnected) el.showModal(); }, 0);
    }}>
      {subjects.length > 0 && <datalist id="sg-known">{subjects.map((x) => <option key={x} value={x} />)}</datalist>}
      <div className="sg-rail">
        <span className="sg-brand">توقّع</span>
        <ol aria-label={tr("خطوات البداية", "Getting started")}>
          {steps.map((label, n) => (
            <li key={label} data-state={n < step ? "done" : n === step ? "current" : "waiting"} aria-current={n === step ? "step" : undefined}>
              <span aria-hidden>{n < step ? "✓" : n + 1}</span>{label}
            </li>
          ))}
        </ol>
        <p className="sg-why">{tr("🧭 بعد ما ترفع: بنحلل (دقيقتين تقريبًا) ← نوريك النتيجة وتبدأ منها ← وبعدها كل حاجة هتلاقيها في 🏠 الرئيسية.", "🧭 After you upload: we analyse (about 2 min) → we show you the result → then everything lives on 🏠 Home.")}</p>
        {!mandatory && onClose && <button type="button" className="link-btn sg-close" onClick={onClose}>{tr("إغلاق", "Close")}</button>}
      </div>

      <div className="sg-panel" key={step}>
        {error && <p className="error sg-error" role="alert">{error}</p>}
        {step === 0 && (
          <>
            <h1 id="sg-title" ref={heading} tabIndex={-1}>{first ? tr(`يلا يا ${first}، ارفع موادك`, `Let's go, ${first} — upload your material`) : tr("ارفع موادك عشان نبدأ", "Upload your material to start")}</h1>
            {rush && ar && <p className="sg-rush">⏳ فاضلّك حوالي {Math.max(1, Math.round((soon! - Date.now()) / 3_600_000))} ساعة. ارفع محاضرة أو امتحان قديم أو صوّر صفحة، ونطبّق خطتك عليها علطول.</p>}
            {path && sys === "university" && (
              <p className={`sg-path ${path}`}>
                {PATHS.find((p) => p.id === path)!.icon} {tr("طريقك:", "Your path:")} <b>{(ar ? PATHS.find((p) => p.id === path)!.ar : PATHS.find((p) => p.id === path)!.en)[0]}</b>
                <button type="button" className="link-btn" onClick={() => { const n = path === "pass" ? "understand" : "pass"; setPath(n); rememberPath(n); }}>{tr("غيّره", "Change")}</button>
              </p>
            )}
            {/* «خطوة واحدة واضحة» (Ibrahim, 16 Dec): a lost student has ONE obvious thing to do — snap a page.
                The typed cards below stay as alternatives. Only before any file is added. */}
            {!items.length && !reading && (
              <button type="button" className="sg-hero-cam" onClick={() => openCam(active)}>
                <span className="sg-hero-cam-emoji" aria-hidden>📸</span>
                <span className="sg-hero-cam-text">
                  <b>{tr("ابدأ في ثانية: صوّر صفحة من ملزمتك", "Start in a second: snap a page")}</b>
                  <small>{tr("صفحة واحدة تكفي — وإحنا نكمّل معاك", "One page is enough — we take it from there")}</small>
                </span>
              </button>
            )}
            <h2 className="sg-have">{!items.length && !reading ? tr("📚 أو عندك ملف جاهز؟ اختار نوعه", "📚 Or have a file ready? Pick its type") : tr("📚 معاك إيه؟", "📚 What do you have?")}</h2>
            <div className="sg-quick" aria-label={tr("معاك إيه؟", "What do you have?")}>
              {HAVE[sys].map((q, i) => (
                <button key={q.id} type="button" style={{ ["--i" as string]: i }} onClick={() => (q.id === "photo" ? openCam(active) : openPick(active, q.kind))}>
                  <span aria-hidden>{q.icon}</span><b>{(ar ? q.ar : q.en)[0]}</b><small>{(ar ? q.ar : q.en)[1]}</small>
                </button>
              ))}
            </div>
            {/* Right under the upload choices (it used to come first, above them): still one tap away, never the main step. */}
            {!items.length && !reading && onSkip && (
              <button type="button" className="btn block sg-skip-top" onClick={onSkip}>
                {tr("مش معايا ملفات دلوقتي ← ابدأ من غير ملفات وارفع بعدين", "No files right now → start without files")}
              </button>
            )}
            <p className="sg-honest">{(ar ? HONEST[sys] : HONEST[sys])[ar ? 0 : 1]}</p>
            <div
              className={`sg-drop ${drag ? "drag" : ""} ${items.length ? "has" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); void add(e.dataTransfer.files, { group: active, kind: null }); }}
            >
              {/* One way in: before any file the «معاك إيه؟» cards above ARE the buttons; this one appears to add more. */}
              {items.length > 0 && (
                <div className="sg-drop-actions">
                  <button type="button" className="btn" onClick={() => openPick(active)}>{tr("➕ ضيف ملفات تانية", "➕ Add more files")}</button>
                </div>
              )}
              <span className="sg-drop-hint">{items.length ? tr("أو اسحب ملفات تانية وحطها هنا", "or drag more files here") : tr("دوس على الكارت اللي يناسب ملفك 👆 · PDF، صور، Word أو PowerPoint · لحد 20 ملف", "Tap the card that fits your file 👆 · PDF, photos, Word or PowerPoint · up to 20 files")}</span>
              <input ref={pick} type="file" accept="application/pdf,image/*,.heic,.heif,.docx,.pptx,.doc,.ppt,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation" multiple hidden onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
              <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
            </div>

            {(items.length > 0 || reading > 0) && (
              <div className="sg-subjects" aria-live="polite">
                {groups.map((g, gi) => {
                  const its = items.filter((m) => m.group === g.id);
                  if (!its.length && !(reading > 0 && g.id === active) && groups.length === 1) return null;
                  const exams = its.filter((m) => m.kind === "exam").length;
                  return (
                    <section key={g.id} className="sg-subject" data-active={g.id === active} style={{ ["--i" as string]: gi }} onClick={() => setActive(g.id)}>
                      <header>
                        <span className="sg-subject-n" aria-hidden>{gi + 1}</span>
                        <label className="sg-subject-name">
                          <span className="sr-only">{tr("اسم المادة", "Subject name")}</span>
                          <input dir="auto" maxLength={120} list={subjects.length ? "sg-known" : undefined} value={g.name} onChange={(e) => rename(g.id, e.target.value)} placeholder={tr("اسم المادة (مثلًا: فيزياء)", "Subject name (e.g. Physics)")} aria-invalid={!!its.length && !g.name.trim()} />
                        </label>
                        <span className="sg-subject-count">{its.length === 1 ? tr("ملف", "1 file") : tr(`${its.length} ملفات`, `${its.length} files`)}</span>
                        {groups.length > 1 && <button type="button" className="sg-x" onClick={(e) => { e.stopPropagation(); dropSubject(g.id); }} aria-label={tr("شيل المادة", "Remove subject")}>×</button>}
                      </header>
                      {known(g.name) && <p className="sg-joins">🔗 {tr(`هيتضاف لمادة «${known(g.name)}» اللي عندك — درجتك وتقدّمك ومحاضراتك محفوظين، والتحليل هيغطي المادة كلها.`, `Joins your “${known(g.name)}” — your mark, progress and lectures stay, and the analysis covers the whole subject.`)}</p>}
                      <ul className="sg-files">
                        {its.map((m, i) => (
                          <li key={m.key} style={{ ["--i" as string]: i }} data-kind={m.kind}>
                            <span className="sg-file-icon" aria-hidden>{KIND_LABEL[m.kind][0]}</span>
                            <div className="sg-file-main">
                              <b dir="auto">{(m.original ?? m.file).name}</b>
                              <span>
                                {m.pages ? pagesLabel(m.pages, ar) + " · " : ""}{m.file.size < 1024 * 1024 ? `${Math.max(1, Math.round(m.file.size / 1024))} KB` : `${(m.file.size / 1024 / 1024).toFixed(1)} MB`}
                                {m.kind === "book" && m.pages ? " · " + tr(`هيتقرا في ${bookPlan(m.pages, m.file.size).ranges} أجزاء، ${BOOK_LANES} مع بعض`, `read in ${bookPlan(m.pages, m.file.size).ranges} ranges, ${BOOK_LANES} at once`) : ""}
                                {m.kind === "exam" ? " · " + tr("هيتحل سؤال سؤال ✅", "will be solved ✅") : ""}
                              </span>
                            </div>
                            <label className="sg-kind">
                              <select value={m.kind} onChange={(e) => setKind(m.key, e.target.value as MaterialKind)} aria-label={tr("نوع الملف", "File type")}>
                                {(Object.keys(KIND_LABEL) as MaterialKind[]).filter((k) => (k === "book" ? isPdf(m.file) : k === "photo" ? !isPdf(m.file) : true)).map((k) => <option key={k} value={k}>{KIND_LABEL[k][0]} {KIND_LABEL[k][ar ? 1 : 2]}</option>)}
                              </select>
                            </label>
                            <button type="button" className="sg-x" onClick={(e) => { e.stopPropagation(); remove(m.key); }} aria-label={tr("شيل الملف", "Remove file")}>×</button>
                          </li>
                        ))}
                        {g.id === active && Array.from({ length: reading }, (_, i) => <li key={"r" + i} className="sg-reading"><span className="sg-file-icon" aria-hidden>🔎</span><div className="sg-file-main"><b>{tr("بنتعرّف على الملف…", "Recognising the file…")}</b><span className="sg-shimmer" /></div></li>)}
                      </ul>
                      <div className="sg-subject-add">
                        <button type="button" onClick={(e) => { e.stopPropagation(); openPick(g.id, "lecture"); }}>➕ 🎓 {tr("محاضرة", "Lecture")}</button>
                        <button type="button" onClick={(e) => { e.stopPropagation(); openPick(g.id, "exam"); }}>➕ 🧾 {tr("امتحان", "Exam")}</button>
                        <button type="button" onClick={(e) => { e.stopPropagation(); openPick(g.id); }}>➕ 📄 {tr("ملف تاني", "Other file")}</button>
                        <button type="button" onClick={(e) => { e.stopPropagation(); openCam(g.id); }} aria-label={tr("صوّر صفحة", "Snap a page")}>➕ 📸</button>
                      </div>
                      {exams === 1 && <small className="sg-tip">💡 {tr("ضيف امتحانات سنين تانية للمادة دي — كل ما تزيد، نكتشف الأسئلة اللي بتتكرر أدق.", "Add other years' papers — more papers, sharper repeats.")}</small>}
                    </section>
                  );
                })}
                {!book && items.length > 0 && groups.length < MAX_SUBJECTS && (
                  <button type="button" className="sg-add-subject" onClick={() => { const id = newSubject(); openPick(id); }}>
                    <span aria-hidden>➕</span>
                    <b>{tr("ضيف مادة تانية", "Add another subject")}</b>
                    <small>{tr(`لحد ${MAX_SUBJECTS} مواد مرة واحدة — كل مادة بتتحلل لوحدها`, `Up to ${MAX_SUBJECTS} subjects — each analysed on its own`)}</small>
                  </button>
                )}
              </div>
            )}
            {items.length > 0 && (
              <div className="sg-recognised" role="status">
                <span>✨ {tr(`اتعرفنا على ${items.length === 1 ? "ملف واحد" : items.length === 2 ? "ملفين" : `${items.length} ملفات`}${filled.length > 1 ? ` في ${filled.length} مواد` : ""}${totalPages ? ` · ${pagesLabel(totalPages, true)}` : ""}`, `Recognised ${items.length} file(s)${filled.length > 1 ? ` in ${filled.length} subjects` : ""}${totalPages ? ` · ${totalPages} pages` : ""}`)}</span>
                <span className="sg-tally">{(Object.keys(KIND_LABEL) as MaterialKind[]).map((k) => { const n = items.filter((m) => m.kind === k).length; return n ? <i key={k}>{KIND_LABEL[k][0]} {n} {KIND_LABEL[k][ar ? 1 : 2]}</i> : null; })}</span>
                <small>{tr("🤖 وأول ما تبدأ، الذكاء الاصطناعي بيتأكد من نوع كل ملف من محتواه — حتى لو اسمه مش واضح.", "🤖 The AI double-checks every file's type from its content.")}</small>
              </div>
            )}
            {!items.length && !reading && (
              <button type="button" className="link-btn sg-skip sg-demo" onClick={() => setDemo(true)}>
                {tr("👀 مش متأكد؟ شوف مثال جاهز للنتيجة الأول (30 ثانية)", "👀 Not sure? See a ready example first (30s)")}
              </button>
            )}
            {demo && <Suspense fallback={null}><DemoSample stage={place?.kind === "uni" ? "uni" : place?.kind === "school" && place.system === "azhar" ? "azhar" : "school"} onClose={() => setDemo(false)} onStart={() => setDemo(false)} /></Suspense>}
            {fileError && <p className="error" role="alert" style={{ whiteSpace: "pre-line" }}>{fileError}</p>}
            {items.length > 0 && problem && <p className="sg-problem" role="status">{problem}</p>}
            {/* «كمّل» shows up only once there is something to continue with (no greyed-out button covering the page). */}
            {cloud && onPriority && (items.length > 0 || book) && <PriorityCard onSubscribe={onPriority} egp={PLAN.egp} />}
            {(items.length > 0 || book) && (
              <div className="sg-actions">
                <button type="button" className="btn primary sg-next" disabled={!!problem || reading > 0} onClick={() => { setIntent(book ? "book" : rush ? "rescue" : "map"); setStep(SIMPLE_GATE ? 2 : 1); }}>{tr("كمّل ←", "Continue →")}</button>
              </div>
            )}
          </>
        )}

        {step === 1 && (
          <>
            <h1 id="sg-title" ref={heading} tabIndex={-1}>{tr("عايز تعمل إيه بموادك؟", "What do you want to do with it?")}</h1>
            <p className="sg-lead">{book ? tr(`كتاب «${book.file.name.replace(/\.pdf$/i, "")}»${book.pages ? ` · ${book.pages} صفحة` : ""}. الكتاب الكامل بيتحول لخريطة فصول تذاكر منها.`, `“${book.file.name}”${book.pages ? ` · ${book.pages} pages` : ""}. A whole book becomes a chapter map you study from.`) : filled.length > 1 ? tr(`${filled.length} مواد جاهزين (${filled.map((g) => g.name.trim() || "؟").join("، ")}). اختار تبدأ بإيه، وهنطبّقه على كل مادة لوحدها.`, `${filled.length} subjects ready. Pick where to start — it applies to each subject.`) : tr(`موادك جاهزة (${items.length === 1 ? "ملف واحد" : items.length === 2 ? "ملفين" : `${items.length} ملفات`}). اختار تبدأ بإيه، وكل الباقي (الشرح، الأسئلة، الخطة، الامتحان) هيتجهز معاه.`, `${items.length} file(s) ready. Pick where to start — explanations, questions, plan and mock come with it.`)}</p>
            {(book ? [{ ar: "", en: "", items: BOOK_INTENTS }] : GROUPS).map((g) => (
              <section className="sg-group" key={g.en || "book"}>
                {g.en && <h2>{ar ? g.ar : g.en}</h2>}
                <div className="sg-intents" role="radiogroup" aria-label={ar ? g.ar || "هدفك" : g.en || "Your goal"}>
                  {g.items.map((x, i) => (
                    <button type="button" role="radio" aria-checked={intent === x.id} key={x.id} style={{ ["--i" as string]: i }} className={intent === x.id ? "on" : ""} onClick={() => setIntent(x.id)}>
                      <span className="sg-intent-icon" aria-hidden>{x.icon}</span>
                      <b>{(ar ? x.ar : x.en)[0]}</b>
                      <span>{(ar ? x.ar : x.en)[1]}</span>
                    </button>
                  ))}
                </div>
              </section>
            ))}
            {!book && <p className="sg-more tiny muted">{tr("✨ أيًّا كان اختيارك، كل الأدوات (بطاقات، ملخص، امتحان تجريبي، أشرح وتصححلي…) هتلاقيها جوه النتيجة.", "✨ Whatever you pick, every tool (cards, summary, mock exam, teach-back…) is inside the result.")}</p>}
            <div className="sg-actions">
              <button type="button" className="btn" onClick={() => setStep(0)}>{tr("رجوع", "Back")}</button>
              <button type="button" className="btn primary sg-next" disabled={!intent} onClick={() => setStep(2)}>{tr("كمّل ←", "Continue →")}</button>
            </div>
          </>
        )}

        {step === 2 && intent && (
          <>
            <h1 id="sg-title" ref={heading} tabIndex={-1}>{tr("آخر لمسة، وبعدها نبدأ", "One last touch, then we start")}</h1>
            {SIMPLE_GATE && (() => {
              const it = [...INTENTS, ...BOOK_INTENTS].find((x) => x.id === intent);
              return it ? (
                <div className="sg-goal-chip">
                  <span aria-hidden>{it.icon}</span>
                  <div><small>{tr("هنبدأ بـ", "We'll start with")}</small><b>{(ar ? it.ar : it.en)[0]}</b></div>
                  <button type="button" className="link-btn" onClick={() => setStep(1)}>{tr("غيّر", "Change")}</button>
                </div>
              ) : null;
            })()}
            {!editGoal && target !== null ? (
              <div className="sg-goal-chip">
                <span aria-hidden>🎯</span>
                <div><small>{tr("هدفك اللي اخترته", "Your goal")}</small><b>{goalLabel(target, ar)}</b></div>
                <button type="button" className="link-btn" onClick={() => setEditGoal(true)}>{tr("غيّر", "Change")}</button>
              </div>
            ) : (
            <fieldset className="sg-goal" aria-required="true">
              <legend>🎯 {tr("هدفك في الامتحان", "Your goal in the exam")}</legend>
              <p className="sg-goal-why">{tr("توقّع بيبني كل حاجة على هدفك: ترتيب الدروس، الخطة، وطريق النجاح.", "Tawaqqa builds everything around it: lesson order, the plan and your route.")}</p>
              <div className="sg-goal-row" role="radiogroup" aria-label={tr("هدفك", "Your goal")}>
                {GOAL_PRESETS.map((g) => (
                  <button type="button" role="radio" key={g.target} aria-checked={!custom && target === g.target} className={!custom && target === g.target ? "on" : ""} onClick={() => { setCustom(false); setTarget(g.target); }}>
                    <span aria-hidden>{g.icon}</span><b>{ar ? g.ar : g.en}</b><small dir="ltr">{g.target === 95 ? "95%+" : `${g.target}%`}</small>
                  </button>
                ))}
                <button type="button" role="radio" aria-checked={custom} className={custom ? "on" : ""} onClick={() => { setCustom(true); setTarget((t) => t ?? 80); }}>
                  <span aria-hidden>✏️</span><b>{tr("رقم تاني", "Other")}</b><small>{tr("حدده إنت", "Your number")}</small>
                </button>
              </div>
              {GOAL_SKIP && target === null && (
                <button type="button" className="link-btn sg-skip" onClick={() => { setCustom(false); setTarget(75); }}>
                  {tr("مش متأكد؟ ابدأ بـ «جيد جدًا» وغيّره بعدين", "Not sure? Start with “Very good” and change it later")}
                </button>
              )}
              {custom && (
                <label className="sg-goal-custom">
                  <span>{tr("عايز تجيب كام في المية؟", "What percent do you want?")}</span>
                  <input type="range" min={50} max={100} step={1} value={target ?? 80} onChange={(e) => setTarget(clampGoal(Number(e.target.value)))} />
                  <b dir="ltr">{target ?? 80}%</b>
                </label>
              )}
            </fieldset>
            )}
            <div className="sg-fields">
              {intent !== "book" && filled.map((g, n) => (
                <label className="field" key={g.id}><span>{filled.length > 1 ? tr(`اسم المادة ${n + 1}`, `Subject ${n + 1}`) : tr("اسم المادة", "Subject")} <small className="muted">· {((n) => n === 1 ? tr("ملف واحد", "1 file") : n === 2 ? tr("ملفين", "2 files") : n <= 10 ? tr(`${n} ملفات`, `${n} files`) : tr(`${n} ملف`, `${n} files`))(items.filter((m) => m.group === g.id).length)}</small></span>
                  <input className="input" dir="auto" maxLength={120} list={subjects.length ? "sg-known" : undefined} value={g.name} onChange={(e) => rename(g.id, e.target.value)} placeholder={tr("مثلًا: فيزياء", "e.g. Physics")} />
                  {known(g.name) && <small className="sg-joins">🔗 {tr(`هيتضاف لمادة «${known(g.name)}» — مش هتتكرر`, `Joins “${known(g.name)}” — no duplicate`)}</small>}
                  {place?.kind === "uni" && (
                    <input className="input sg-teacher" dir="auto" maxLength={120} value={g.teacher ?? ""} onChange={(e) => setGroups((gs) => gs.map((x) => (x.id === g.id ? { ...x, teacher: e.target.value } : x)))} placeholder={tr("اسم الدكتور (اختياري) — بندوّر على امتحاناته في بنك الدفعة", "Professor (optional) — we look for their past exams")} aria-label={tr("اسم الدكتور", "Professor")} />
                  )}
                </label>
              ))}
              {filled.length > 1 && <p className="sg-multi">📚 {tr(`هنحلل ${filled.length} مواد ورا بعض — كل مادة بتاخد تحليل كامل لوحدها (توقّع + خطة + امتحان + حلول امتحاناتها).`, `We'll analyse ${filled.length} subjects one after another — each gets its own full analysis.`)}</p>}
              <label className="field"><span>{tr("ميعاد الامتحان", "Exam date")} {needsDate ? "" : tr("(اختياري)", "(optional)")}</span>
                <input className="input" type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} />
              </label>
              {cloud && intent !== "book" && items.some((m) => m.kind === "exam") && (
                <label className="check sg-share"><input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} /><span>📚 <b>{tr("شارك امتحاناتك دي مع دفعتك", "Share these past exams with your batch")}</b> — {tr("بعد مراجعة الإدارة بتساعد زمايلك في نفس المادة يتوقعوا أدق، وكل امتحان يتقبل بياخدلك 🎁 تحليل هدية. (اسمك مش بيظهر)", "after admin review they sharpen predictions for your classmates, and each approved paper earns you 🎁 a free analysis. (Your name isn't shown)")}</span></label>
              )}
              {SIMPLE_GATE
                ? <p className="tiny muted sg-pledge">🛡️ {tr("بدوستك على «ابدأ» إنت بتأكد إن الملفات دي محاضرات أو امتحانات قديمة اتعقدت قبل كده، ومش امتحانات مسربة.", "By pressing Start you confirm these are lectures or past exams already sat — not leaked papers.")}</p>
                : <label className="check"><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} /><span>{t.integrity}</span></label>}
            </div>
            <div className="sg-pipeline">
              <b>{tr("اللي هيحصل أول ما تدوس «ابدأ»:", "What happens when you press Start:")}</b>
              <ol>{pipeline.map((p, i) => <li key={p} style={{ ["--i" as string]: i }}>{p}</li>)}</ol>
              {intent === "book" && plan && <span className="sg-eta">{tr(`⏱️ تقريبًا ${plan.rounds * 2}–${plan.rounds * 4} دقايق، وتقدر تقفل الصفحة وترجع تكمّل.`, `⏱️ About ${plan.rounds * 2}–${plan.rounds * 4} minutes; you can close the page and resume.`)}</span>}
            </div>
            <div className="sg-actions">
              <button type="button" className="btn" onClick={() => setStep(SIMPLE_GATE ? 0 : 1)}>{tr("رجوع", "Back")}</button>
              <button type="button" className="btn primary sg-go" disabled={!ready} onClick={launch}>{filled.length > 1 && intent !== "book" ? tr(`🚀 حلّل الـ ${filled.length} مواد`, `🚀 Analyse ${filled.length} subjects`) : tr("🚀 ابدأ دلوقتي", "🚀 Start now")}</button>
            </div>
            {missing && <p className="sg-missing" role="status">{missing}</p>}
          </>
        )}
      </div>
    </dialog>
  );
}

const fileId = (f: File) => `${f.name}|${f.size}|${f.lastModified}`;

/** A real PDF starts with "%PDF" even when pdf-lib can't open it (encrypted, odd structure): the AI may still read it. */
async function looksLikePdf(f: File): Promise<boolean> {
  try { return new TextDecoder().decode(await f.slice(0, 1024).arrayBuffer()).includes("%PDF"); } catch { return false; }
}

/** Why a file couldn't be added, and what to do — one line each, in the student's words. */
function whyText(why: string, name: string, ar: boolean): string {
  const tr = (a: string, e: string) => (ar ? a : e);
  if (why === "empty") return tr("الملف فاضي (0 بايت). لو من Google Drive: نزّله على الموبايل الأول وبعدين ارفعه.", "The file is empty. If it's from Google Drive, download it first.");
  if (why === "office_legacy") return tr("ده Word/PowerPoint قديم (.doc/.ppt). افتحه واحفظه PDF أو .pptx/.docx وارفعه تاني.", "Old .doc/.ppt: save it as PDF or .docx/.pptx.");
  if (why === "office_empty") return tr("الشرايح دي صور من غير كلام. احفظها PDF (ملف ← حفظ باسم ← PDF) وارفعها، والذكاء هيقرا الصور.", "These slides are pictures: save as PDF and upload.");
  if (why === "office_broken") return tr("الملف بايظ أو مش مكتمل التحميل. نزّله تاني وارفعه.", "The file looks damaged: download it again.");
  if (why === "pdf_broken") return tr("ده مش PDF سليم (ممكن يكون اتحمّل ناقص). نزّله تاني أو صوّر الصفحات.", "Not a valid PDF: download it again or photograph the pages.");
  if (/\.(heic|heif)$/i.test(name) || why === "image_convert") return tr("صورة آيفون (HEIC) والمتصفح ده مش بيفتحها. ابعتها لنفسك على واتساب ونزّلها، أو من الإعدادات ← الكاميرا ← Most Compatible.", "iPhone HEIC photo this browser can't open: send it to yourself on WhatsApp first, or set Camera → Most Compatible.");
  if (why === "unsupported_type") return tr("الصيغة دي مش مدعومة. ارفع PDF، صورة، Word (.docx) أو PowerPoint (.pptx).", "Unsupported: upload a PDF, photo, .docx or .pptx.");
  return tr("مقدرناش نقرا الملف ده. ارفعه PDF أو صورة واضحة.", "Couldn't read this file: upload a PDF or a clear photo.");
}
