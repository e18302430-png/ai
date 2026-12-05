/**
 * «ابدأ بموادك» — the student's first step, and the only way in: upload YOUR material
 * (a whole book, photos of pages, handouts and notes, past exams). Tawaqqa recognises each file,
 * asks «عايز تعمل إيه؟», then launches the workflow straight away. No sample subject, no empty start:
 * everything the platform does afterwards learns from these files.
 */
import { useEffect, useRef, useState } from "react";
import { prepareDocument, type AnalyzeInput, type PendingFile } from "../lib/api";
import { FACULTIES, THANAWEYA_TRACKS, UNIVERSITIES } from "../lib/catalog";
import { AZHAR_TRACKS } from "../lib/subjects";
import { bookPlan, classify, pagesLabel, fileKindOf, guessSubject, isPdf, pdfPages, selectionProblem, BOOK_LANES, type Material, type MaterialKind } from "../lib/materials";
import type { StudyPlace } from "../lib/studentProfile";
import { useT } from "./context";
import "./start-gate.css";

export type StartIntent = "map" | "route" | "rescue" | "exam" | "plan" | "cards" | "summary" | "book";

const KIND_LABEL: Record<MaterialKind, [string, string, string]> = {
  book: ["📚", "كتاب كامل", "Whole book"],
  exam: ["🧾", "امتحان سابق", "Past exam"],
  lecture: ["🎓", "محاضرة", "Lecture"],
  notes: ["📝", "مذكرة / ملزمة", "Notes / handout"],
  photo: ["📸", "صورة صفحة", "Page photo"],
};

const INTENTS: { id: StartIntent; icon: string; ar: [string, string]; en: [string, string] }[] = [
  { id: "map", icon: "🎯", ar: ["أعرف هييجي إيه في الامتحان", "كل موضوع ونسبة إنه ييجي، والسبب من موادك"], en: ["Know what will come up", "Every topic, its chance and why — from your files"] },
  { id: "route", icon: "🛣️", ar: ["أوصل لدرجة معينة بأقل مجهود", "أقل عدد مواضيع يوصلك للدرجة اللي عايزها"], en: ["Reach a target score", "The fewest topics that get you there"] },
  { id: "rescue", icon: "🚨", ar: ["الامتحان قرّب جدًا", "جدول طوارئ ساعة بساعة بأهم حاجة"], en: ["The exam is very close", "An hour-by-hour emergency plan"] },
  { id: "exam", icon: "📝", ar: ["امتحان تجريبي بأسلوب الممتحن", "أسئلة شبه الامتحان وتصحيح فوري"], en: ["A mock exam in the examiner's style", "Exam-like questions, marked instantly"] },
  { id: "plan", icon: "📅", ar: ["خطة مذاكرة يوم بيوم", "لحد يوم الامتحان، بالأهم الأول"], en: ["A day-by-day plan", "Up to exam day, most important first"] },
  { id: "cards", icon: "🃏", ar: ["بطاقات أراجع بيها", "بترجعلك قبل ما تنسى المعلومة"], en: ["Flashcards", "They come back right before you forget"] },
  { id: "summary", icon: "🌙", ar: ["ملخص ليلة الامتحان", "أهم النقط في صفحة واحدة"], en: ["The exam-eve sheet", "The key points on one page"] },
];
const BOOK_INTENTS: { id: StartIntent; icon: string; ar: [string, string]; en: [string, string] }[] = [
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

export function StartGate({ name, cloud, mandatory, hidden, error, place, onAnalyze, onBook, onClose }: {
  name: string;
  cloud: boolean;
  mandatory: boolean;
  /** Kept mounted (with the files) while the analysis runs, so a failure comes back here. */
  hidden?: boolean;
  error?: string | null;
  place?: StudyPlace | null;
  onAnalyze: (input: AnalyzeInput, intent: StartIntent) => void;
  onBook: (file: File, intent: StartIntent) => void;
  onClose?: () => void;
}) {
  const { t, lang } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const pick = useRef<HTMLInputElement>(null);
  const cam = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const [items, setItems] = useState<Material[]>([]);
  const [reading, setReading] = useState(0);
  const [fileError, setFileError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [intent, setIntent] = useState<StartIntent | null>(null);
  const [subject, setSubject] = useState("");
  const [examDate, setExamDate] = useState("");
  const [agreed, setAgreed] = useState(false);
  const first = name.trim().split(/\s+/)[0];

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (hidden) el.close();
    else if (!el.open) el.showModal();
    return () => el.close();
  }, [hidden]);
  useEffect(() => { heading.current?.focus(); }, [step]);

  const book = items.find((m) => m.kind === "book");
  const problem = selectionProblem(items, cloud, ar);
  const totalPages = items.reduce((s, m) => s + (m.pages ?? (m.kind === "photo" ? 1 : 0)), 0);
  const plan = book?.pages ? bookPlan(book.pages, book.file.size) : null;
  const intents = book ? BOOK_INTENTS : INTENTS;

  async function add(list: FileList | File[] | null) {
    if (!list) return;
    const picked = Array.from(list).slice(0, Math.max(0, 40 - items.length));
    if (!picked.length) return;
    setFileError(null);
    setReading((n) => n + picked.length);
    const errors: string[] = [];
    await Promise.all(picked.map(async (raw) => {
      try {
        const pdf = isPdf(raw);
        const pages = pdf ? await pdfPages(raw) : null;
        const kind = classify(raw, pages);
        // Photos are compressed on the device; PDFs go as they are (a whole book is split on the server).
        const file = pdf ? raw : await prepareDocument(raw);
        setItems((current) => [...current, { key: crypto.randomUUID(), file, kind, pages }]);
        if (!subject) {
          const guess = guessSubject(raw.name);
          if (guess) setSubject((s) => s || guess);
        }
      } catch {
        errors.push(raw.name);
      } finally {
        setReading((n) => n - 1);
      }
    }));
    if (errors.length) setFileError(tr(`مقدرناش نقرا: ${errors.join("، ")}. ارفع PDF أو صورة JPG/PNG واضحة.`, `Couldn't read: ${errors.join(", ")}. Upload a PDF or a clear JPG/PNG.`));
  }

  const setKind = (key: string, kind: MaterialKind) => setItems((xs) => xs.map((m) => (m.key === key ? { ...m, kind } : m)));
  const remove = (key: string) => setItems((xs) => xs.filter((m) => m.key !== key));

  const needsDate = intent === "rescue" || intent === "plan";
  const ready = !!intent && !problem && agreed && (intent === "book" || subject.trim().length > 0) && (!needsDate || !!examDate);

  function launch() {
    if (!ready || !intent) return;
    if (intent === "book" && book) return onBook(book.file, intent);
    const files: PendingFile[] = items.map((m) => ({ key: m.key, file: m.file, kind: fileKindOf(m.kind), label: m.kind === "exam" ? (/20\d\d/.exec(m.file.name)?.[0] ?? "") : "" }));
    onAnalyze({ ...placeInput(place, lang), subject: subject.trim(), teacher: "", examDate, lang, out: "auto", hints: "", files }, intent);
  }

  const steps = [tr("ارفع موادك", "Upload your material"), tr("عايز تعمل إيه؟", "What do you want?"), tr("ابدأ", "Launch")];
  const pipeline = intent === "book" && plan
    ? [tr(`نقسّم ${book!.pages} صفحة لـ ${plan.ranges} أجزاء`, `Split ${book!.pages} pages into ${plan.ranges} ranges`), tr(`نقرا ${Math.min(BOOK_LANES, plan.ranges)} أجزاء مع بعض في نفس الوقت`, `Read ${Math.min(BOOK_LANES, plan.ranges)} ranges at the same time`), tr("نجمعهم في خريطة فصول واحدة", "Merge them into one chapter map"), tr("تبدأ تذاكر فصل فصل", "You start chapter by chapter")]
    : [tr("نقرا كل ملف ونفهمه", "Read and understand every file"), tr("نطلّع المواضيع ونحسب احتمال كل واحد", "Extract topics and score each one"), tr("نبني الامتحان والخطة والبطاقات", "Build the mock, plan and cards"), intent ? tr(`نفتحلك «${[...INTENTS, ...BOOK_INTENTS].find((i) => i.id === intent)!.ar[0]}»`, `Open “${[...INTENTS, ...BOOK_INTENTS].find((i) => i.id === intent)!.en[0]}”`) : tr("نفتحلك اللي اخترته", "Open what you chose")];

  return (
    <dialog ref={dialog} className="sg" aria-labelledby="sg-title" onCancel={(e) => { if (mandatory) e.preventDefault(); else onClose?.(); }}>
      <div className="sg-rail">
        <span className="sg-brand">توقّع</span>
        <ol aria-label={tr("خطوات البداية", "Getting started")}>
          {steps.map((label, n) => (
            <li key={label} data-state={n < step ? "done" : n === step ? "current" : "waiting"} aria-current={n === step ? "step" : undefined}>
              <span aria-hidden>{n < step ? "✓" : n + 1}</span>{label}
            </li>
          ))}
        </ol>
        <p className="sg-why">{tr("كل حاجة في توقّع بتتعلم من موادك إنت: التوقع، والخطة، والامتحان، ومساعد الواتساب.", "Everything in Tawaqqa learns from YOUR material: predictions, plan, mock and the WhatsApp assistant.")}</p>
        {!mandatory && onClose && <button type="button" className="link-btn sg-close" onClick={onClose}>{tr("إغلاق", "Close")}</button>}
      </div>

      <div className="sg-panel" key={step}>
        {error && <p className="error sg-error" role="alert">{error}</p>}
        {step === 0 && (
          <>
            <h1 id="sg-title" ref={heading} tabIndex={-1}>{first ? tr(`يلا يا ${first}، ارفع موادك`, `Let's go, ${first} — upload your material`) : tr("ارفع موادك عشان نبدأ", "Upload your material to start")}</h1>
            <p className="sg-lead">{tr("كتاب كامل لحد 500 صفحة، صور من الكتاب أو الكشكول، مذكرات وملازم، أو امتحانات قديمة. توقّع بيتعرّف على كل ملف لوحده.", "A whole book up to 500 pages, photos of pages or notebooks, handouts, or past exams. Tawaqqa recognises each file.")}</p>
            <div
              className={`sg-drop ${drag ? "drag" : ""} ${items.length ? "has" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); void add(e.dataTransfer.files); }}
            >
              <div className="sg-kinds" aria-hidden>
                {(["book", "photo", "notes", "exam"] as const).map((k) => <span key={k}><b>{KIND_LABEL[k][0]}</b>{KIND_LABEL[k][ar ? 1 : 2]}</span>)}
              </div>
              <div className="sg-drop-actions">
                <button type="button" className="btn primary" onClick={() => pick.current?.click()}>{tr("📤 اختار ملفات", "📤 Choose files")}</button>
                <button type="button" className="btn" onClick={() => cam.current?.click()}>{tr("📸 صوّر صفحة", "📸 Snap a page")}</button>
              </div>
              <span className="sg-drop-hint">{tr("أو اسحب الملفات وحطها هنا · PDF أو صور", "or drag files here · PDF or images")}</span>
              <input ref={pick} type="file" accept="application/pdf,image/*" multiple hidden onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
              <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void add(e.target.files); e.target.value = ""; }} />
            </div>

            {(items.length > 0 || reading > 0) && (
              <ul className="sg-files" aria-live="polite">
                {items.map((m, i) => (
                  <li key={m.key} style={{ ["--i" as string]: i }} data-kind={m.kind}>
                    <span className="sg-file-icon" aria-hidden>{KIND_LABEL[m.kind][0]}</span>
                    <div className="sg-file-main">
                      <b dir="auto">{m.file.name}</b>
                      <span>
                        {m.pages ? pagesLabel(m.pages, ar) + " · " : ""}{m.file.size < 1024 * 1024 ? `${Math.max(1, Math.round(m.file.size / 1024))} KB` : `${(m.file.size / 1024 / 1024).toFixed(1)} MB`}
                        {m.kind === "book" && m.pages ? " · " + tr(`هيتقرا في ${bookPlan(m.pages, m.file.size).ranges} أجزاء، ${BOOK_LANES} مع بعض`, `read in ${bookPlan(m.pages, m.file.size).ranges} ranges, ${BOOK_LANES} at once`) : ""}
                      </span>
                    </div>
                    <label className="sg-kind">
                      <select value={m.kind} onChange={(e) => setKind(m.key, e.target.value as MaterialKind)} aria-label={tr("نوع الملف", "File type")}>
                        {(Object.keys(KIND_LABEL) as MaterialKind[]).filter((k) => (k === "book" ? isPdf(m.file) : k === "photo" ? !isPdf(m.file) : true)).map((k) => <option key={k} value={k}>{KIND_LABEL[k][0]} {KIND_LABEL[k][ar ? 1 : 2]}</option>)}
                      </select>
                    </label>
                    <button type="button" className="sg-x" onClick={() => remove(m.key)} aria-label={tr("شيل الملف", "Remove file")}>×</button>
                  </li>
                ))}
                {Array.from({ length: reading }, (_, i) => <li key={"r" + i} className="sg-reading"><span className="sg-file-icon" aria-hidden>🔎</span><div className="sg-file-main"><b>{tr("بنتعرّف على الملف…", "Recognising the file…")}</b><span className="sg-shimmer" /></div></li>)}
              </ul>
            )}
            {items.length > 0 && <p className="sg-recognised">✨ {tr(`اتعرفنا على ${items.length === 1 ? "ملف واحد" : items.length === 2 ? "ملفين" : `${items.length} ملفات`}${totalPages ? ` · ${pagesLabel(totalPages, true)}` : ""}`, `Recognised ${items.length} file(s)${totalPages ? ` · ${totalPages} pages` : ""}`)}</p>}
            {fileError && <p className="error" role="alert">{fileError}</p>}
            {items.length > 0 && problem && <p className="sg-problem" role="status">{problem}</p>}
            <div className="sg-actions">
              <button type="button" className="btn primary sg-next" disabled={!!problem || reading > 0} onClick={() => { setIntent(book ? "book" : null); setStep(1); }}>{tr("كمّل ←", "Continue →")}</button>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <h1 id="sg-title" ref={heading} tabIndex={-1}>{tr("عايز تعمل إيه بموادك؟", "What do you want to do with it?")}</h1>
            <p className="sg-lead">{book ? tr(`كتاب «${book.file.name.replace(/\.pdf$/i, "")}»${book.pages ? ` · ${book.pages} صفحة` : ""}. الكتاب الكامل بيتحول لخريطة فصول تذاكر منها.`, `“${book.file.name}”${book.pages ? ` · ${book.pages} pages` : ""}. A whole book becomes a chapter map you study from.`) : tr(`موادك جاهزة (${items.length === 1 ? "ملف واحد" : items.length === 2 ? "ملفين" : `${items.length} ملفات`}). اختار هدفك، وكل الباقي (الخريطة، الخطة، الامتحان، البطاقات) هيتعمل معاه.`, `${items.length} file(s) ready. Pick your goal — the map, plan, mock and cards are built with it.`)}</p>
            <div className="sg-intents" role="radiogroup" aria-label={tr("هدفك", "Your goal")}>
              {intents.map((x, i) => (
                <button type="button" role="radio" aria-checked={intent === x.id} key={x.id} style={{ ["--i" as string]: i }} className={intent === x.id ? "on" : ""} onClick={() => setIntent(x.id)}>
                  <span className="sg-intent-icon" aria-hidden>{x.icon}</span>
                  <b>{(ar ? x.ar : x.en)[0]}</b>
                  <span>{(ar ? x.ar : x.en)[1]}</span>
                </button>
              ))}
            </div>
            <div className="sg-actions">
              <button type="button" className="btn" onClick={() => setStep(0)}>{tr("رجوع", "Back")}</button>
              <button type="button" className="btn primary sg-next" disabled={!intent} onClick={() => setStep(2)}>{tr("كمّل ←", "Continue →")}</button>
            </div>
          </>
        )}

        {step === 2 && intent && (
          <>
            <h1 id="sg-title" ref={heading} tabIndex={-1}>{tr("آخر لمسة، وبعدها نبدأ", "One last touch, then we start")}</h1>
            <div className="sg-fields">
              {intent !== "book" && (
                <label className="field"><span>{tr("اسم المادة", "Subject")}</span>
                  <input className="input" dir="auto" maxLength={120} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder={tr("مثلًا: فيزياء — الباب الثالث", "e.g. Physics — chapter 3")} />
                </label>
              )}
              <label className="field"><span>{tr("ميعاد الامتحان", "Exam date")} {needsDate ? "" : tr("(اختياري)", "(optional)")}</span>
                <input className="input" type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} />
              </label>
              <label className="check"><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} /><span>{t.integrity}</span></label>
            </div>
            <div className="sg-pipeline">
              <b>{tr("اللي هيحصل أول ما تدوس «ابدأ»:", "What happens when you press Start:")}</b>
              <ol>{pipeline.map((p, i) => <li key={p} style={{ ["--i" as string]: i }}>{p}</li>)}</ol>
              {intent === "book" && plan && <span className="sg-eta">{tr(`⏱️ تقريبًا ${plan.rounds * 2}–${plan.rounds * 4} دقايق، وتقدر تقفل الصفحة وترجع تكمّل.`, `⏱️ About ${plan.rounds * 2}–${plan.rounds * 4} minutes; you can close the page and resume.`)}</span>}
            </div>
            <div className="sg-actions">
              <button type="button" className="btn" onClick={() => setStep(1)}>{tr("رجوع", "Back")}</button>
              <button type="button" className="btn primary sg-go" disabled={!ready} onClick={launch}>{tr("🚀 ابدأ دلوقتي", "🚀 Start now")}</button>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
