import { arCount } from "../lib/arCount";
import { readBookmark } from "../lib/readingBookmark";
import { useEffect, useState } from "react";
import { fetchLearnQuizHistory, type LearnQuizHistoryItem } from "../lib/api";
import { nextStep, type StepTab } from "../lib/nextStep";
import { getSession, supabase } from "../lib/supabase";
import { isSample } from "../lib/store";
import type { SavedAnalysis } from "../lib/types";
import { useT } from "../ui/context";

type BookActivity = { id: string; name: string; pages: number; status: "running" | "done"; updated_at: string };
type Stage = { name: string; state: "done" | "current" | "waiting" };
type Activity = { key: string; title: string; type: string; at: string; pending: boolean; summary: string; action: string; open: () => void; stages: Stage[] };

async function ownBookActivity(): Promise<BookActivity[]> {
  if (!supabase) return [];
  const session = await getSession();
  if (!session) return [];
  const { data, error } = await supabase.from("book_jobs")
    .select("id,name,pages,status,updated_at").eq("user_id", session.user.id)
    .in("status", ["running", "done"]).order("updated_at", { ascending: false }).limit(30);
  if (error) throw new Error("book_activity_unavailable");
  return data as BookActivity[];
}

export function StudyJourney({ items, onOpen, onBook, onQuiz }: {
  items: SavedAnalysis[];
  onOpen: (id: string, tab?: StepTab) => void;
  onBook: (id: string, resumeReading?: boolean) => void;
  onQuiz: (attempt: LearnQuizHistoryItem) => void;
}) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => lang === "ar" ? ar : en;
  const [books, setBooks] = useState<BookActivity[]>([]);
  const [quizzes, setQuizzes] = useState<LearnQuizHistoryItem[]>([]);
  const [gallery, setGallery] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [bookUnavailable, setBookUnavailable] = useState(false);
  const [quizUnavailable, setQuizUnavailable] = useState(false);
  useEffect(() => {
    let active = true;
    void ownBookActivity().then((data) => { if (active) setBooks(data); })
      .catch(() => { if (active) setBookUnavailable(true); });
    void fetchLearnQuizHistory().then(({ history }) => { if (active) setQuizzes(history); })
      .catch(() => { if (active) setQuizUnavailable(true); });
    return () => { active = false; };
  }, []);

  const saved: Activity[] = [
    ...items.filter((item) => !isSample(item.result.id)).map((item): Activity => {
      const step = nextStep(item, lang);
      const tab = step.id === "date" ? "map" : step.tab;
      return {
        key: `course:${item.result.id}`, title: item.result.meta.subject || item.result.course_title,
        type: tr("مادة محلّلة", "Analysed course"), at: item.result.created_at, pending: false,
        summary: step.id === "date"
          ? tr(`اتجهّزت خريطة فيها ${arCount(item.result.topics.length, "topic")}. افتحها واختار تبدأ منين.`, `Your map has ${item.result.topics.length} topics. Open it to choose where to start.`)
          : step.title,
        action: step.id === "date" ? tr("افتح الخريطة", "Open map") : step.cta,
        open: () => onOpen(item.result.id, tab),
        stages: [
          { name: tr("تحليل المادة", "Course analysis"), state: "done" },
          { name: tr("خريطة الدروس", "Topic map"), state: "done" },
          { name: tr("مذاكرة وتدريب", "Study and practise"), state: item.done.mock ? "done" : "current" },
        ],
      };
    }),
    ...books.flatMap((book): Activity[] => {
      const bookmark = book.status === "done" && readBookmark(book.id);
      if (!bookmark) return [];
      return [{ key: "bookmark:" + book.id, title: bookmark.title, type: tr("علامة قراءة", "Reading bookmark"),
        at: bookmark.updated, pending: true, summary: [book.name, bookmark.pages, bookmark.note || bookmark.quote.slice(0,160)].filter(Boolean).join(" · "),
        action: tr("كمّل من المقطع المحفوظ", "Resume saved passage"), open: () => onBook(book.id, true),
        stages: [{name: tr("الكتاب جاهز", "Book ready"), state: "done"}, {name: tr("مراجعة الفصل", "Chapter review"), state: "current"}] }];
    }),
    ...books.map((book): Activity => {
      const done = book.status === "done";
      return {
        key: `book:${book.id}`, title: book.name || tr("كتاب PDF", "PDF textbook"),
        type: tr("كتاب PDF", "PDF textbook"), at: book.updated_at, pending: !done,
        summary: done
          ? tr(`خريطة الفصول والملخص جاهزين للفتح · ${book.pages} صفحة في الملف`, `Chapter map and summary are ready · ${book.pages} pages in this file`)
          : tr(`الكتاب مرفوع · ${book.pages} صفحة في الملف. افتحه عشان تكمّل تحليل الأجزاء المتبقية.`, `Uploaded · ${book.pages} pages. Open it to resume the remaining parts.`),
        action: done ? tr("افتح خريطة الكتاب", "Open book map") : tr("كمّل تحليل الكتاب", "Resume book analysis"),
        open: () => onBook(book.id),
        stages: [
          { name: tr("رفع الكتاب", "Upload"), state: "done" },
          { name: tr("تحليل الأجزاء", "Analyse parts"), state: done ? "done" : "current" },
          { name: tr("خريطة الفصول", "Chapter map"), state: done ? "done" : "waiting" },
        ],
      };
    }),
    ...quizzes.map((quiz): Activity => {
      const done = !!quiz.submitted_at;
      return {
        key: `quiz:${quiz.id}`, title: quiz.lesson || quiz.subject,
        type: tr("اختبار تشخيصي", "Diagnostic quiz"), at: quiz.submitted_at ?? quiz.created_at ?? "", pending: !done,
        summary: done
          ? tr(`نتيجتك المحفوظة ${quiz.score ?? "—"} من ${quiz.total}. افتح التصحيح عشان تراجع فهمك.`, `Saved score: ${quiz.score ?? "—"}/${quiz.total}. Open the feedback to review your understanding.`)
          : tr(`اتحفظت ${quiz.answered} من ${quiz.total} إجابات. كمّل من آخر سؤال وصلت له.`, `${quiz.answered}/${quiz.total} answers saved. Pick up where you left off.`),
        action: done ? tr("راجع النتيجة", "Review result") : tr("كمّل الاختبار", "Resume quiz"),
        open: () => onQuiz(quiz),
        stages: [
          { name: tr("الأسئلة", "Questions"), state: "done" },
          { name: tr("إجاباتك", "Your answers"), state: done ? "done" : "current" },
          { name: tr("التصحيح", "Feedback"), state: done ? "done" : "waiting" },
        ],
      };
    }),
  ].sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
  const finished = saved.filter((item) => !item.pending);
  const activity = gallery && finished.length ? finished : [...saved.filter((item) => item.pending), ...finished].slice(0, 5);
  const focused = activity.find((item) => item.key === selected) ?? activity[0];
  if (!focused) return null;

  return (
    <section className="study-journey" aria-labelledby="study-journey-title">
      <header><h2 id="study-journey-title">{tr("مسار مذاكرتك", "Your study workflow")}</h2></header>
      {finished.length > 0 && <div className="chips">
        <button type="button" className="btn" aria-pressed={!gallery} onClick={() => setGallery(false)}>{tr("كمّل مذاكرتك", "Continue studying")}</button>
        <button type="button" className="btn" aria-pressed={gallery} onClick={() => setGallery(true)}>{tr("نتائجي المحفوظة", "My saved results")} · {finished.length}</button>
      </div>}
      <div className="study-journey-layout">
        <div className="study-journey-activity" role="group" aria-label={tr("أنشطتك المحفوظة", "Saved activities")}>
          {activity.map((item) => (
            <button key={item.key} type="button" aria-pressed={item.key === focused.key} onClick={() => setSelected(item.key)}>
              <span>{item.type}</span><b dir="auto">{item.title}</b>
            </button>
          ))}
        </div>
        <article className="study-journey-detail" key={focused.key} aria-live="polite">
          <h3 dir="auto">{focused.title}</h3>
          <ol className="study-journey-track">
            {focused.stages.map((stage) => (
              <li key={stage.name} data-state={stage.state} aria-current={stage.state === "current" ? "step" : undefined}>
                <span className="study-journey-dot" aria-hidden="true">{stage.state === "done" ? "✓" : ""}</span>
                <span>{stage.name}</span>
              </li>
            ))}
          </ol>
          <p>{focused.summary}</p>
          <button className="btn" type="button" onClick={focused.open}>{focused.action}</button>
        </article>
      </div>
      {(bookUnavailable || quizUnavailable) && <p className="small">{tr("بعض الأنشطة المحفوظة تعذّر تحميلها.", "Some saved activity could not be loaded.")}</p>}
    </section>
  );
}
