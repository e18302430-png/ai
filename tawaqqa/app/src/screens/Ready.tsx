import { arCount } from "../lib/arCount";
import type { SavedAnalysis } from "../lib/types";
import type { Tab } from "./Result";
import { useT } from "../ui/context";
import { JourneyRoad } from "../ui/JourneyRoad";
import { useState } from "react";
import { TelegramConnect } from "../ui/TelegramConnect";
import { cloud } from "../lib/supabase";
import "./ready.css";

/**
 * «🎉 جاهز!» — the screen between «we analysed it» and the app. Says plainly what we found and
 * made, gives ONE obvious next step (fitting what was uploaded), and explains the three places the
 * student will ever need — so nobody wonders where the home page is.
 */
/** Some files arrive without a real name (only their kind): never show "past_exam" to a student. */
const KIND_NAME: Record<string, [string, string]> = { past_exam: ["امتحان قديم", "Past exam"], lecture: ["محاضرة", "Lecture"], book: ["كتاب", "Book"], notes: ["ملزمة", "Notes"], syllabus: ["المنهج", "Syllabus"], exam: ["امتحان", "Exam"] };
const fileTitle = (title: string | undefined, kind: string, ar: boolean) => (title && !KIND_NAME[title] ? title : KIND_NAME[title || kind]?.[ar ? 0 : 1] ?? KIND_NAME[kind]?.[ar ? 0 : 1] ?? title ?? "");

export function Ready({ item, preferred, others, onOpen, onHome }: {
  item: SavedAnalysis;
  /** The tab the student asked for at upload, if any. */
  preferred?: Tab;
  /** Other subjects analysed in the same upload. */
  others: number;
  onOpen: (tab: Tab) => void;
  onHome: () => void;
}) {
  const { lang } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  const r = item.result;
  const papers = r.examPapers ?? [];
  const questions = papers.reduce((n, p) => n + p.questions.length, 0);
  const solved = papers.reduce((n, p) => n + p.questions.filter((q) => q.answer).length, 0);
  const files = r.detectedFiles ?? [];
  const lectures = files.filter((f) => f.kind === "lecture").length;
  const top = r.topics[0];
  const subject = r.meta.subject;

  // One clear next step: what they asked for, else what they uploaded.
  const main: Tab = preferred ?? (papers.length ? "papers" : lectures ? "tutor" : "map");
  const ACTIONS: Record<string, { icon: string; t: string; d: string }> = {
    papers: { icon: "🧾", t: tr("شوف امتحانك محلول", "See your exam solved"), d: tr(`${arCount(solved || questions, "question")} بحل نموذجي — حاول الأول وبعدين اعرض الحل`, `${solved || questions} questions with model answers`) },
    tutor: { icon: "🧑‍🏫", t: tr("اشرحلي الدرس", "Explain the lesson"), d: tr("المدرّس يشرحلك من موادك ويسألك لحد ما تفهم", "The tutor explains from your files") },
    map: { icon: "🎯", t: tr("شوف الأكتر احتمالًا", "See the most likely topics"), d: top ? tr(`أعلى موضوع: «${top.name}» (${Math.round(top.probability * 100)}%)`, `Top: “${top.name}”`) : "" },
    exam: { icon: "📝", t: tr("امتحن نفسك", "Test yourself"), d: tr(`امتحان تجريبي ${arCount(r.mock_exam.questions.length, "question")} بأسلوب الممتحن`, `${r.mock_exam.questions.length}-question mock exam`) },
    plan: { icon: "📅", t: tr("خطتي يوم بيوم", "My day-by-day plan"), d: tr("جدول لحد يوم الامتحان", "A schedule to exam day") },
    route: { icon: "🛣️", t: tr("طريقي لهدفي", "Route to my goal"), d: tr("أقل مواضيع توصلك لهدفك", "Fewest topics to your goal") },
    qbank: { icon: "✍️", t: tr("اتدرّب بأسئلة", "Practise"), d: tr("أسئلة على كل موضوع وتصحيح فوري", "Questions per topic") },
    cards: { icon: "🃏", t: tr("بطاقات المراجعة", "Flashcards"), d: tr(`${r.flashcards?.length ?? 0} بطاقة`, `${r.flashcards?.length ?? 0} cards`) },
    summary: { icon: "🌙", t: tr("ورقة المراجعة", "Revision sheet"), d: tr("كل المهم في صفحة", "Everything on one page") },
  };
  const primary = ACTIONS[main] ?? ACTIONS.map;
  const alts = (["map", "tutor", "exam", "papers"] as Tab[]).filter((x) => x !== main && (x !== "papers" || papers.length)).slice(0, 3);

  const made: [string, string][] = [
    ...(papers.length ? [["🧾", tr(`حلّينا ${arCount(solved || questions, "question")} من ${papers.length === 1 ? "امتحانك" : arCount(papers.length, "exam")}`, `Solved ${solved || questions} questions from ${papers.length} paper(s)`)] as [string, string]] : []),
    ["🔮", tr(`توقّعنا احتمال ${arCount(r.topics.length, "topic")}`, `Ranked ${r.topics.length} topics`)],
    ["📝", tr(`امتحان تجريبي ${arCount(r.mock_exam.questions.length, "question")}`, `A ${r.mock_exam.questions.length}-question mock`)],
    ...(r.flashcards?.length ? [["🃏", tr(`${r.flashcards.length} بطاقة مراجعة`, `${r.flashcards.length} flashcards`)] as [string, string]] : []),
  ];

  return (
    <main className="screen rd">
      <JourneyRoad at={2} />
      <section className="rd-hero">
        <span className="rd-burst" aria-hidden>🎉</span>
        <h1>{tr(`خلّصنا «${subject}»!`, `“${subject}” is ready!`)}</h1>
        {r.readNote && <p className="banner" role="note">{r.readNote}</p>}
        {files.length > 0 && (
          <p className="rd-found">
            {tr("اتعرّفنا على: ", "We recognised: ")}
            {files.slice(0, 4).map((f, i) => <span key={i}>{f.kind === "past_exam" ? "🧾" : f.kind === "lecture" ? "🎓" : f.kind === "book" ? "📚" : "📄"} {fileTitle(f.title, f.kind, ar)}</span>)}
            {files.length > 4 && <span>+{files.length - 4}</span>}
          </p>
        )}
        <ul className="rd-made">{made.map(([i, t]) => <li key={t}><span aria-hidden>{i}</span>{t}</li>)}</ul>
        {others > 0 && <p className="rd-others">✅ {tr(`و${others === 1 ? "مادة تانية اتحللت" : ` ${others} مواد تانية اتحللوا`} — هتلاقيهم في الرئيسية.`, `${others} more subject(s) are on Home.`)}</p>}
      </section>

      <section className="rd-next" aria-labelledby="rd-next-t">
        <h2 id="rd-next-t">{tr("👇 ابدأ من هنا", "👇 Start here")}</h2>
        <button type="button" className="rd-primary" onClick={() => onOpen(main)}>
          <span aria-hidden>{primary.icon}</span>
          <span><b>{primary.t}</b><small>{primary.d}</small></span>
          <span aria-hidden>{ar ? "←" : "→"}</span>
        </button>
        <div className="rd-alts">
          {alts.map((x) => (
            <button key={x} type="button" onClick={() => onOpen(x)}><span aria-hidden>{ACTIONS[x].icon}</span>{ACTIONS[x].t}</button>
          ))}
        </div>
      </section>

      {cloud && <ReadyTelegram />}

      <section className="rd-map" aria-labelledby="rd-map-t">
        <h2 id="rd-map-t">🧭 {tr("إزاي هتتنقل في توقّع؟ 3 أماكن بس", "Getting around: just 3 places")}</h2>
        <ol>
          <li><span aria-hidden>🏠</span><div><b>{tr("الرئيسية", "Home")}</b><small>{tr("كل يوم: بتقولك خطوة واحدة تعملها دلوقتي، بزرار واحد.", "Every day: one next step, one button.")}</small></div></li>
          <li><span aria-hidden>📚</span><div><b>{tr(`صفحة المادة («${subject}»)`, `The subject page (“${subject}”)`)}</b><small>{tr("4 أبواب بس: 🎯 ابدأ هنا · 🧑‍🏫 اشرحلي · 📝 اختبرني · 📂 ملفاتي.", "Just 4 doors: Start · Explain · Test me · My files.")}</small></div></li>
          <li><span aria-hidden>➕</span><div><b>{tr("زرار الرفع", "The upload button")}</b><small>{tr("في نص الشريط تحت: ضيف امتحان أو محاضرة أو مادة جديدة في أي وقت.", "In the middle of the bottom bar: add an exam, lecture or subject any time.")}</small></div></li>
        </ol>
        <button type="button" className="btn rd-home" onClick={onHome}>🏠 {tr("خدني للرئيسية", "Take me Home")}</button>
      </section>
    </main>
  );
}

/** After the first analysis — the moment the student has seen the value — invite them to Telegram. Hidden once linked. */
function ReadyTelegram() {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const [linked, setLinked] = useState<boolean | null>(null);
  if (linked) return null;
  return (
    <section className="rd-tg" style={linked === null ? { display: "none" } : undefined}>
      <b>📲 {tr("خلّي التوقّع ده يمشي معاك كل يوم", "Take this prediction with you every day")}</b>
      <small>{tr("على تيليجرام: خطة الصبح، تحدّي 5 أسئلة، واللي الدكتور قال عليه مهم — من غير ما تفتح الموقع.", "On Telegram: a morning plan, a 5-question challenge, and what the doctor stressed.")}</small>
      <TelegramConnect onStatus={(st) => setLinked(!!st.linked || !st.configured)} />
    </section>
  );
}
