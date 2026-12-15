import { trackVisit } from "../lib/track";
import { MODELS } from "../lib/bacFacts";
import { QuizFocus, type Confidence } from "../ui/QuizFocus";
import { VisualText } from "../ui/VisualText";
import { VoiceQuestion } from "../ui/VoiceQuestion";
import type { StudyDraft } from "./TutorStart";
import { useEffect, useMemo, useRef, useState } from "react";
import { aiBusyText, learn, answerLearnQuiz, fetchActiveLearnQuiz, fetchLearnQuizHistory, fetchLearningProfile, bankSearch, ApiError, type LearnQuiz, type ActiveLearnAttempt, type LearnQuizResult, type LearnQuizHistoryItem, type LearningProfile, type BankItem } from "../lib/api";
import { THANAWEYA_TRACKS, type Subject, type Track } from "../lib/catalog";
import { AZHAR_TRACKS, subjectsFor } from "../lib/subjects";
import type { StudyPlace } from "../lib/studentProfile";
import { buildPlan, toISODate } from "../lib/plan";
import { curriculumSlug } from "../lib/curriculumCatalog";
import { TOFAS_PRACTICE } from "../lib/config";
import { TOFAS_STARTERS, isTofasSubject } from "../lib/tofas";
import type { RankedTopic } from "../lib/types";
import { useT } from "../ui/context";

const SHARIA = /فقه|تفسير|حديث|توحيد|سيرة|قرآن|تجويد|عقيدة/;
type QuizContext = ActiveLearnAttempt["meta"];
type Sys = "thanaweya" | "azhar" | "bac" | "university";

/**
 * «ذاكر دلوقتي — من غير ما ترفع أي ملف»: pick a subject (from the student's own stage) and immediately
 * get an explanation, a diagnostic quiz, key concepts, a plan from YOUR lesson list, or ask anything.
 * Everything here is general knowledge, clearly labelled — uploads stay optional and make it personal.
 */
export function Learn({ place, onUpload, onLeave, draft, attemptId }: { place: StudyPlace | null; onUpload: () => void; onLeave: () => void; draft?: StudyDraft; attemptId?: string }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const initial = useMemo(() => {
    if (place?.kind === "uni") return { sys: "university" as Sys, track: place.facultyId, curriculumKey: `university:${place.universityId}:${place.facultyId}:year-${place.year}`, subjects: subjectsFor(place.facultyId) };
    if (place?.kind === "school") {
      const t = (place.system === "azhar" ? AZHAR_TRACKS : THANAWEYA_TRACKS).find((x: Track) => x.id === place.trackId);
      return { sys: (place.system === "azhar" ? "azhar" : /^bac/.test(place.trackId) ? "bac" : "thanaweya") as Sys, track: t?.ar ?? place.trackId, curriculumKey: `${place.system}:${place.trackId}`, subjects: t?.subjects ?? [] };
    }
    const t = THANAWEYA_TRACKS[0];
    return { sys: "thanaweya" as Sys, track: t.ar, curriculumKey: `thanaweya:${t.id}`, subjects: t.subjects };
  }, [place]);
  const [subject, setSubject] = useState<string>(initial.subjects[0]?.ar ?? "");
  const [custom, setCustom] = useState(draft?.subject ?? "");
  const [lesson, setLesson] = useState(draft?.lesson ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [explained, setExplained] = useState<StudyDraft | null>(null);
  const [resumable, setResumable] = useState<Awaited<ReturnType<typeof fetchActiveLearnQuiz>>["attempt"]>(null);
  const [quiz, setQuiz] = useState<LearnQuiz | null>(null);
  const [quizContext, setQuizContext] = useState<QuizContext | null>(null);
  const [review, setReview] = useState<{ concept: string; correct: number; total: number } | null>(null);
  const [quizResult, setQuizResult] = useState<LearnQuizResult | null>(null);
  const [answerBusy, setAnswerBusy] = useState(false);
  const [confidence, setConfidence] = useState<Record<string, Confidence>>({});
  const [mistakeSearch, setMistakeSearch] = useState("");
  const [picked, setPicked] = useState<Record<number, number>>({});
  const [history, setHistory] = useState<LearnQuizHistoryItem[]>([]);
  const [learningProfile, setLearningProfile] = useState<LearningProfile | null>(null);
  const [bankSources, setBankSources] = useState<BankItem[]>([]);
  const [selectedSourceId, setSelectedSourceId] = useState("");
  const [chat, setChat] = useState<{ role: "user" | "assistant"; content: string }[]>([]);
  const [q, setQ] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [planOpen, setPlanOpen] = useState(false);
  const [lessons, setLessons] = useState("");
  const [examDate, setExamDate] = useState("");
  const subj = (custom.trim() || subject).trim();
  // Arrived with a lesson (tried before sign-up, or typed on the landing page): explain it right away.
  const autoRan = useRef(false);
  useEffect(() => {
    if (!draft || attemptId || autoRan.current) return;
    autoRan.current = true;
    // Already explained before sign-up: show that same explanation now (no second wait, no credit).
    if (draft.text) { setText(draft.text); setExplained({ subject: draft.subject, lesson: draft.lesson }); return; }
    // No lesson (e.g. the توفاس entry presets the subject only): land on the picker, spend no AI call.
    if (!draft.lesson.trim()) return;
    void run("explain", undefined, draft);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Came from «جرّب» / the landing with a lesson: the explanation is what they came for, so it's what they see
  // first (it used to sit under the subject picker and the tool cards, below the fold).
  const outRef = useRef<HTMLElement>(null);
  const showOut = useRef(!!draft && !attemptId);
  useEffect(() => {
    if (!text || !showOut.current) return;
    showOut.current = false;
    requestAnimationFrame(() => outRef.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
  }, [text]);
  const reviewAttempt = history.find((item) => item.id === attemptId && item.result);
  const stableSubjectKey = (name: string) => {
    const known = initial.subjects.find((item) => item.ar === name || item.en === name);
    return curriculumSlug(known?.en ?? name);
  };
  const sharia = initial.sys === "azhar" && SHARIA.test(subj);
  const currentLessons = learningProfile?.lessons.filter((item) => item.curriculumKey === initial.curriculumKey) ?? [];
  const currentConcepts = learningProfile?.concepts.filter((item) => item.curriculumKey === initial.curriculumKey) ?? [];
  const currentAttempts = currentLessons.reduce((sum, item) => sum + item.attempts, 0);
  const currentQuestions = currentLessons.reduce((sum, item) => sum + item.questions, 0);
  useEffect(() => {
    let alive = true;
    void fetchLearnQuizHistory().then(({ history: items }) => { if (alive) setHistory(items); }).catch(() => {});
    void fetchLearningProfile().then(({ profile }) => { if (alive) setLearningProfile(profile); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    let alive = true;
    setBankSources([]);
    setSelectedSourceId("");
    if (!subj) return () => { alive = false; };
    void bankSearch({
      level: initial.sys === "university" ? "university" : "thanaweya",
      faculty: initial.sys === "university" ? initial.track : undefined,
      subject: subj,
    }).then((items) => {
      if (alive) setBankSources(items.filter((item) => item.mimetype === "application/pdf"));
    }).catch(() => {
      if (alive) setBankSources([]);
    });
    return () => { alive = false; };
  }, [initial.sys, initial.track, subj]);

  useEffect(() => {
    let alive = true;
    void fetchActiveLearnQuiz(attemptId).then(({ attempt }) => {
      if (!alive || !attempt) return;
      setResumable(attempt);
    }).catch(() => {
      // Resume is best-effort; the rest of the learning screen remains usable if unavailable.
    });
    return () => { alive = false; };
  }, [attemptId]);


  function resumeQuiz() {
    const attempt = resumable;
    if (!attempt) return;
    setErr(null);
    setText(null);
    setExplained(null);
    setQuizResult(null);
    setResumable(null);
    setQuiz(attempt.quiz);
    setQuizContext(attempt.meta);
    setReview(null);
    setSubject(attempt.meta.subject);
    setCustom("");
    setLesson(attempt.meta.lesson);
    setPicked(Object.fromEntries(attempt.answers.flatMap((answer, index) => answer === null ? [] : [[index, answer]])));
  }

  async function run(action: "explain" | "concepts" | "quiz", focusConcept?: string, target?: StudyDraft, sourceId?: string, retest?: { context: QuizContext; baseline: NonNullable<typeof review> }) {
    if (busy || answerBusy) return;
    const targetSubject = target?.subject ?? subj;
    const targetLesson = target?.lesson ?? lesson.trim();
    if (!targetSubject) return setErr(tr("اختار المادة الأول.", "Pick a subject first."));
    if (action === "explain" && !targetLesson) return setErr(tr("اكتب اسم الدرس اللي عايز تفهمه.", "Type the lesson name."));
    setBusy(action); setErr(null);
    try {
      const context = retest?.context ?? {
        system: initial.sys, track: initial.track, curriculumKey: initial.curriculumKey,
        subjectKey: stableSubjectKey(targetSubject), subject: targetSubject, lesson: targetLesson,
        sourceId: action === "quiz" ? (sourceId ?? selectedSourceId) || undefined : undefined,
      };
      const r = await learn({
        ...context, action, focusConcept, lang,
        curriculumKey: context.curriculumKey ?? undefined,
        subjectKey: context.subjectKey ?? undefined,
      });
      setQuizContext(r.quiz ? context : null);
      setReview(r.quiz ? retest?.baseline ?? null : null);
      setQuiz(r.quiz ?? null);
      setQuizResult(null);
      setPicked({});
      setText(r.text ?? null);
      setExplained(action === "explain" && r.text ? { subject: targetSubject, lesson: targetLesson } : null);
      if (r.quiz) setResumable(null);
    } catch (e) {
      setErr(errText(e instanceof ApiError ? e.code : ""));
    } finally {
      setBusy(null);
    }
  }
  async function chooseAnswer(index: number, choice: number, certainty?: Confidence) {
    if (!quiz || busy || picked[index] !== undefined || answerBusy || quizResult) return;
    setAnswerBusy(true); setErr(null);
    try {
      const saved = await answerLearnQuiz(quiz.id, index, choice);
      if (certainty) setConfidence((current) => ({ ...current, [quiz.id + ":" + index]: certainty }));
      setPicked((current) => ({ ...current, [index]: choice }));
      if (saved.result) {
        setQuizResult(saved.result);
        void fetchLearnQuizHistory().then(({ history: items }) => setHistory(items)).catch(() => {});
        void fetchLearningProfile().then(({ profile }) => setLearningProfile(profile)).catch(() => {});
      }
    } catch (e) {
      setErr(errText(e instanceof ApiError ? e.code : ""));
    } finally { setAnswerBusy(false); }
  }

  async function ask() {
    const question = q.trim();
    if (!question || !subj) return;
    setBusy("ask"); setErr(null);
    setChat((c) => [...c, { role: "user", content: question }]); setQ("");
    try {
      const r = await learn({ action: "ask", system: initial.sys, track: initial.track, curriculumKey: initial.curriculumKey, subjectKey: stableSubjectKey(subj), subject: subj, lesson: lesson.trim(), question, lang });
      setChat((c) => [...c, { role: "assistant", content: r.text ?? "" }]);
    } catch (e) {
      setChat((c) => c.slice(0, -1)); setQ(question);
      setErr(errText(e instanceof ApiError ? e.code : ""));
    } finally {
      setBusy(null);
    }
  }
  const errText = (code: string) =>
    code === "quota_exceeded" ? tr("خلص رصيد الأسئلة النهارده (كل أداة هنا = سؤال). المشتركين بياخدوا 15 في اليوم.", "Out of questions for today.")
    : code === "sharia_needs_book" ? tr("المواد الشرعية بنشرحها من كتابك المقرر بس — ارفعه وهنشرح منه بالحرف.", "Religious subjects are explained from your own book only — upload it.")
    : code === "exam_blackout" ? tr("الأدوات واقفة وقت الامتحانات الرسمية. بالتوفيق 💙", "Paused during official exams.")
    : code === "source_not_found" ? tr("الملف لم يعد متاحًا في بنك المادة أو لم تتم مراجعته بعد.", "This source is no longer available or has not been approved.")
    : code === "source_mismatch" ? tr("الملف لا يطابق المادة أو الكلية المختارة.", "The source does not match the selected subject or faculty.")
    : code === "source_pdf_only" ? tr("التدريب من البنك يدعم ملفات PDF حاليًا فقط.", "Bank-based practice currently supports PDF files only.")
    : code === "source_too_large" ? tr("الملف كبير للتدريب المباشر. اختر ملف PDF أقصر من 50 صفحة و15 ميجابايت.", "Choose a PDF under 50 pages and 15 MB.")
    : aiBusyText(code, lang === "ar") ?? tr("حصلت مشكلة، جرّب تاني.", "Something went wrong.");

  const conceptScores = new Map<string, { concept: string; correct: number; total: number }>();
  for (const result of quizResult?.results ?? []) {
    const concept = result.concept?.trim();
    const key = concept ? curriculumSlug(concept) : "";
    if (!concept || !key) continue;
    const score = conceptScores.get(key) ?? { concept, correct: 0, total: 0 };
    score.total += 1;
    if (result.correct) score.correct += 1;
    conceptScores.set(key, score);
  }
  const reviewCandidates = [...conceptScores.values()]
    .filter((score) => score.correct < score.total)
    .sort((a, b) => (b.total - b.correct) - (a.total - a.correct));
  const reviewed = review && conceptScores.get(curriculumSlug(review.concept));

  // «خطة من دروسك»: no AI — the student's own lesson list → day-by-day plan with spaced reviews.
  const plan = useMemo(() => {
    const names = lessons.split("\n").map((x) => x.trim()).filter(Boolean).slice(0, 60);
    if (!planOpen || names.length < 2 || !/^\d{4}-\d{2}-\d{2}$/.test(examDate)) return null;
    const topics = names.map((n, i) => ({ id: `l${i}`, name: n, probability: 0.6 - i * 0.002 })) as unknown as RankedTopic[];
    return { days: buildPlan(topics, {}, examDate), names: new Map(names.map((n, i) => [`l${i}`, n])) };
  }, [lessons, examDate, planOpen]);

  if (quiz && !quizResult) return <QuizFocus key={quiz.id} quiz={quiz} picked={picked} saving={answerBusy} error={err} onSave={chooseAnswer} onLeave={onLeave} />;
  const mistakes = history.flatMap((attempt) => (attempt.result?.results ?? []).flatMap((entry, index) =>
    entry.correct ? [] : [{ attempt, entry, index }]));
  const needle = mistakeSearch.trim().toLocaleLowerCase();
  const filteredMistakes = mistakes.filter(({ attempt, entry }) =>
    [attempt.subject, attempt.lesson, entry.concept, entry.explanation].join(" ").toLocaleLowerCase().includes(needle));
  return (
    <main className="screen stack-lg" style={{ maxWidth: 820 }}>
      <section className="learn-hero">
        <h2>{tr("مساعد توقّع الذكي", "Tawaqqa AI Tutor")}</h2>
        <p className="muted small" style={{ margin: 0 }}>{tr(`${initial.track || ""} · شرح، امتحان تشخيصي، أهم المفاهيم، خطة، ومدرّس تسأله. ده شرح عام — لما ترفع كتابك أو امتحانات مدرسك، كل حاجة بتتخصص على مادتك أنت.`, "Explanations, diagnostic quiz, key concepts, a plan and a tutor. General knowledge — upload your book or past exams to make it yours.")}</p>
      </section>

      {/* Prompt 1 · Phase 1a: the Ministry's own sample-paper pages (link-only, no AI). Thanaweya/Bac only for now. */}
      {lang === "ar" && place?.kind === "school" && place.system === "thanaweya" && (
        <details className="card">
          <summary><b>📄 النماذج الاسترشادية الرسمية</b> <span className="muted small">· من موقع الوزارة نفسه</span></summary>
          <div className="stack" style={{ gap: 6, marginTop: 8 }}>
            {MODELS.filter((m) => m.url).map((m) => (
              <a key={m.url} className="btn" href={m.url} target="_blank" rel="noopener noreferrer" onClick={() => trackVisit("learn_official_papers")}>{m.who} ↗</a>
            ))}
            <span className="muted small">نزّل النموذج، وصوّره وارفعه هنا، وإحنا نحلّه ونشرحه سؤال سؤال.</span>
          </div>
        </details>
      )}

      <section className="card stack">
        <b>{tr("المادة", "Subject")}</b>
        <div className="chips">
          {initial.subjects.slice(0, 18).map((s: Subject) => (
            <button key={s.ar} className={`pill subj-pick ${!custom && subject === s.ar ? "on" : ""}`} onClick={() => { setSubject(s.ar); setCustom(""); }}>{lang === "ar" ? s.ar : s.en}</button>
          ))}
        </div>
        <input className="input" value={custom} onChange={(e) => setCustom(e.target.value)} maxLength={160} placeholder={tr("أو اكتب اسم المادة (مثلًا: محاسبة 1، Anatomy)", "Or type the subject")} />
        <input className="input" value={lesson} onChange={(e) => setLesson(e.target.value)} maxLength={200} placeholder={tr("الدرس أو الفصل (مثلًا: قانون أوم، الباب التالت)", "Lesson or chapter")} />
        {bankSources.length > 0 && !sharia && (
          <div className="stack" style={{ gap: 6 }}>
            <label className="small" htmlFor="learn-bank-source">{tr("مصدر التدريب (اختياري)", "Practice source (optional)")}</label>
            <select id="learn-bank-source" className="input" value={selectedSourceId} onChange={(e) => setSelectedSourceId(e.target.value)}>
              <option value="">{tr("شرح عام بدون ملف من البنك", "General practice — no bank file")}</option>
              {bankSources.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.subject}{item.track ? " · " + item.track : ""} · {item.year} · {item.kind === "exam" ? tr("امتحان قديم", "Past exam") : item.kind === "syllabus" ? tr("توصيف مقرر", "Syllabus") : item.kind === "lecture" ? tr("محاضرة", "Lecture") : tr("ملخص", "Notes")}{item.official ? " · " + tr("رسمي", "Official") : ""}
                </option>
              ))}
            </select>
            <span className="muted small">{tr("لو اخترت ملفًا معتمدًا من بنك المادة، هتتولد الأسئلة من محتواه فقط. ملفات PDF حتى 50 صفحة.", "Choose an approved bank PDF to generate questions from its contents only. Up to 50 pages.")}</span>
          </div>
        )}
        {sharia && <div className="banner small">📖 {tr("المواد الشرعية بنشرحها من كتابك المقرر بس، بالحرف ومن غير فتاوى. ارفع الكتاب من «لخّص كتابك».", "Religious subjects are taught from your own book only.")} <button className="link-btn" onClick={onUpload}>{tr("ارفع الكتاب", "Upload")}</button></div>}
        {TOFAS_PRACTICE && isTofasSubject(subj) && (
          <div className="stack" style={{ gap: 6, borderTop: "1px solid var(--line)", paddingTop: 10 }}>
            <b>⚡ {tr("جاهز لامتحان توفاس؟ ابدأ بأي مفهوم:", "Ready for the TOFAS exam? Start with any concept:")}</b>
            <div className="chips">
              {TOFAS_STARTERS.map((c) => (
                <button key={c.ar} className="pill" disabled={!!busy} onClick={() => { const name = lang === "ar" ? c.ar : c.en; setLesson(name); void run("quiz", undefined, { subject: subj, lesson: name }); }}>
                  {lang === "ar" ? c.ar : c.en}
                </button>
              ))}
            </div>
            <span className="muted small">{tr("دي عناوين عامة تبدأ بيها التدريب — مش منهج توفاس الرسمي. الأسئلة بيكتبها توقّع بأسلوب الامتحان، ومش أسئلة وزارة ولا الامتحان الحقيقي. المنهج والنماذج الرسمية على قناة «مدرستنا ٣» ومنصة «كيريو».", "General starting topics — not the official TOFAS syllabus. Questions are Tawaqqa-written in exam style, not ministry or the real exam. The official syllabus and samples are on «مدرستنا ٣» and the «Qureo» platform.")}</span>
          </div>
        )}
      </section>

      {reviewAttempt?.result && !quiz && (
        <section className="card stack" aria-labelledby="saved-quiz-heading">
          <h3 id="saved-quiz-heading">{tr("مراجعة النتيجة", "Review result")} · {reviewAttempt.result.score}/{reviewAttempt.result.total}</h3>
          {reviewAttempt.result.results.map((answer, index) => (
            <div key={index} className="stack small">
              <b>{answer.correct ? tr("إجابة صحيحة", "Correct answer") : tr("تحتاج مراجعة", "Needs review")} · {answer.concept || index + 1}</b>
              <span dir="auto">{answer.explanation}</span>
              {!answer.correct && answer.concept?.trim() && (
                <button type="button" className="btn secondary" disabled={!!busy} onClick={() => {
                  const concept = answer.concept!.trim();
                  const key = curriculumSlug(concept);
                  const matched = reviewAttempt.result!.results.filter((entry) => entry.concept && curriculumSlug(entry.concept) === key);
                  void run("quiz", concept.slice(0, 120), reviewAttempt, undefined, {
                    context: { subject: reviewAttempt.subject, lesson: reviewAttempt.lesson, system: reviewAttempt.system,
                      track: reviewAttempt.track, curriculumKey: reviewAttempt.curriculumKey, subjectKey: reviewAttempt.subjectKey,
                      sourceId: answer.source?.id },
                    baseline: { concept, correct: matched.filter((entry) => entry.correct).length, total: matched.length },
                  });
                }}>{tr(`درّبني على ${answer.concept}`, `Practise ${answer.concept}`)}</button>
              )}
            </div>
          ))}
        </section>
      )}
      {resumable && !quiz && (
        <section className="card row-between wrap">
          <span>{resumable.meta.subject}{resumable.meta.lesson && ` · ${resumable.meta.lesson}`}</span>
          <button className="btn secondary" disabled={!!busy} onClick={resumeQuiz}>{tr("كمّل اختبارك السابق", "Resume previous quiz")}</button>
        </section>
      )}
      <div className="learn-actions">
        <button disabled={!!busy || sharia} onClick={() => run("explain")}><span>📖</span><b>{tr("اشرحلي الدرس", "Explain the lesson")}</b><small>{tr("من الأول بأمثلة", "From scratch, with examples")}</small></button>
        <button disabled={!!busy || sharia} onClick={() => run("quiz")}><span>🎯</span><b>{tr("امتحان تشخيصي", "Diagnostic quiz")}</b><small>{tr("6 أسئلة تعرف مستواك", "6 questions to find your level")}</small></button>
        <button disabled={!!busy || sharia} onClick={() => run("concepts")}><span>🧠</span><b>{tr("أهم المفاهيم", "Key concepts")}</b><small>{tr("التعريفات والقوانين والغلطات", "Definitions, formulas, pitfalls")}</small></button>
        <button disabled={!!busy} onClick={() => setPlanOpen((x) => !x)}><span>📅</span><b>{tr("خطة من دروسك", "Plan from your lessons")}</b><small>{tr("من غير ذكاء اصطناعي — فورًا", "Instant, no AI")}</small></button>
      </div>
      {busy && busy !== "ask" && <p className="muted small">⏳ {tr("بنجهّزلك…", "Preparing…")}</p>}
      {err && <div className="error small">{err}</div>}

      {text && (
        <section ref={outRef} className="card stack" aria-live="polite" style={{ scrollMarginTop: 12 }}>
          {explained && <h3 dir="auto">{explained.lesson}</h3>}
          <div className="learn-text" dir="auto"><VisualText text={text} /></div>
          {explained && (
            <button className="btn primary" disabled={!!busy} onClick={() => run("quiz", undefined, explained, "")}>
              {tr("اختبر فهمي في نفس الدرس", "Test my understanding of this lesson")}
            </button>
          )}
        </section>
      )}

      {learningProfile && currentLessons.length > 0 && !quiz && (
        <section className="card stack">
          <b>{tr("ملف تعلّمك من إجاباتك", "Your learning profile")}</b>
          <span className="muted small">{tr(`حلّيت ${currentAttempts} اختبارًا — ${currentQuestions} سؤالًا محفوظًا`, `${learningProfile.completedAttempts} completed quizzes — ${learningProfile.totalQuestions} saved questions`)}</span>
          {currentLessons.slice(0, 6).map((item) => (
            <div key={[item.curriculumKey,item.subjectKey,item.lessonKey].join("|")} className="row-between small" style={{ gap: 12, borderTop: "1px solid var(--line)", paddingTop: 8 }}>
              <div className="stack" style={{ gap: 2 }}>
                <b>{item.subject}{item.lesson ? " — " + item.lesson : ""}</b>
                <span className="muted">{item.attempts} {tr("اختبار", "attempts")} · {item.questions} {tr("سؤال", "questions")} · {item.accuracy}%</span>
              </div>
              <b>{item.status === "focus" ? tr("يحتاج تركيز", "Focus") : item.status === "strong" ? tr("قوي", "Strong") : item.status === "practice" ? tr("محتاج تدريب", "Practice") : tr("بيانات أولية", "Early signal")}</b>
            </div>
          ))}
          {currentConcepts.length > 0 && (
            <div className="stack" style={{ gap: 6, paddingTop: 8 }}>
              <b>{tr("تحليل المفاهيم", "Concept-level signals")}</b>
              {currentConcepts.slice(0, 8).map((item) => (
                <div key={[item.curriculumKey,item.subjectKey,item.lessonKey,item.concept].join("|")} className="row-between small" style={{ gap: 12 }}>
                  <div className="stack" style={{ gap: 2 }}>
                  <span>{item.concept} · {item.accuracy}% · {item.attempts} {tr("اختبار", "attempts")}</span>
                  <b>{item.status === "focus" ? tr("راجعها", "Review") : item.status === "strong" ? tr("متقن", "Strong") : item.status === "practice" ? tr("تدريب", "Practice") : tr("بيانات أولية", "Early data")}</b>
                </div>
                {item.status === "focus" && item.curriculumKey === initial.curriculumKey && (
                  <button className="btn secondary" disabled={!!busy || !!quiz} onClick={() => run("quiz", item.concept, { subject: item.subject, lesson: item.lesson }, "")}>
                    {tr("درّبني عليها", "Practice this")}
                  </button>
                )}
                </div>
              ))}
            </div>
          )}
          <span className="muted small">{tr(learningProfile.note, "Based only on saved quiz answers. At least two attempts are needed to confirm a weak lesson.")}</span>
        </section>
      )}

      {mistakes.length > 0 && !quiz && <details className="card stack">
        <summary>{tr("دفتر غلطاتي", "My mistake notebook")} · {mistakes.length}</summary>
        <label className="field">{tr("ابحث بالمادة أو الدرس أو المفهوم", "Search by subject, lesson or concept")}
          <input type="search" className="input" value={mistakeSearch} onChange={(event) => setMistakeSearch(event.target.value)} />
        </label>
        {filteredMistakes.length === 0 && <p>{tr("مفيش نتيجة بالكلمة دي. جرّب اسم الدرس.", "No match. Try the lesson name.")}</p>}
        {filteredMistakes.map(({ attempt, entry, index }) => <article key={attempt.id + ":" + index} className="stack">
          <h3 dir="auto">{attempt.subject} · {attempt.lesson} · {index + 1}</h3>
          <b>{entry.concept}</b><p dir="auto">{entry.explanation}</p>
          {entry.concept && <button className="btn" disabled={!!busy} onClick={() => {
            const concept = entry.concept!;
            const related = attempt.result!.results.filter((item) => item.concept === concept);
            const context = { ...attempt, sourceId: entry.source?.id };
            void run("quiz", concept.slice(0, 120), context, entry.source?.id ?? "", { context, baseline: { concept, correct: related.filter((item) => item.correct).length, total: related.length } });
          }}>{tr("جرّب سؤال جديد على المفهوم", "Practise this concept again")}</button>}
        </article>)}
      </details>}
      {history.length > 0 && !quiz && (
        <section className="card stack">
          <b>{tr("سجل اختباراتك السابقة", "Your previous quizzes")}</b>
          {history.slice(0, 8).map((item) => (
            <div key={item.id} className="row-between small" style={{ gap: 12, borderTop: "1px solid var(--line)", paddingTop: 8 }}>
              <div className="stack" style={{ gap: 2 }}>
                <b>{item.subject}{item.lesson ? " — " + item.lesson : ""}</b>
                <span className="muted">{item.submitted_at ? tr("مكتمل", "Completed") : tr("غير مكتمل", "In progress")} · {item.answered}/{item.total} {tr("إجابة", "answers")}</span>
              </div>
              <b>{item.score === null ? "—" : item.score + "/" + item.total}</b>
            </div>
          ))}
        </section>
      )}
      {quiz && (
        <section className="stack">
          <p className="muted small" style={{ margin: 0 }}>📚 {quiz.coverage_note}</p>
          {quizResult && (
            <div className="card stack" style={{ gap: 6 }}>
              <b style={{ fontSize: 20 }}>{tr(`نتيجتك المحفوظة: ${quizResult.score} من ${quizResult.total}`, `Saved score: ${quizResult.score}/${quizResult.total}`)}</b>
              <span className="small">{tr("إجاباتك وأخطاؤك اتحفظت في ملف تعلّمك.", "Your answers and mistakes are saved to your learning record.")}</span>
              {review && (
                <div className="stack small" aria-live="polite">
                  <b dir="auto">{review.concept}</b>
                  {reviewed
                    ? <span>{tr(`الإجابات الصحيحة على المفهوم ده: قبل التدريب ${review.correct}/${review.total}، وبعده ${reviewed.correct}/${reviewed.total}.`, `Correct answers on this concept: ${review.correct}/${review.total} before practice and ${reviewed.correct}/${reviewed.total} after.`)}</span>
                    : <span>{tr("الأسئلة الجديدة مفيهاش نفس تصنيف المفهوم، فنعرض الدرجة العامة بس.", "The new questions have no matching concept label. Use the overall score above.")}</span>}
                </div>
              )}
              {quizContext && reviewCandidates.length > 0 && (
                <div className="stack" style={{ gap: 6 }}>
                  <b>{tr("اتدرّب على اللي غلطت فيه", "Practise what you missed")}</b>
                  {reviewCandidates.map((baseline) => (
                    <button key={curriculumSlug(baseline.concept)} className="btn secondary" disabled={!!busy} dir="auto"
                      onClick={() => run("quiz", baseline.concept.slice(0, 120), quizContext, undefined, { context: quizContext, baseline })}>
                      {tr(`درّبني على ${baseline.concept}`, `Practise ${baseline.concept}`)}
                    </button>
                  ))}
                </div>
              )}
              <span className="small">{tr("عايز التدريب يبقى بأسلوب ممتحنك أنت؟ ارفع امتحانات السنين اللي فاتت وتوقّع هيرتبلك المنهج من الأهم للأقل.", "Want practice in YOUR examiner's style? Upload past exams.")}</span>
              <button className="btn primary" onClick={onUpload}>{tr("حلّل امتحانات مدرسي", "Analyse my teacher's exams")}</button>
            </div>
          )}
          {quiz.questions.map((qq, i) => (
            <article key={i} className="card stack q" style={{ gap: 6 }}>
              <b dir="auto">{i + 1}. {qq.stem}</b>
              {qq.options.map((o, k) => {
                const chosen = picked[i];
                const graded = quizResult?.results[i];
                const cls = graded ? (k === graded.correct_option ? "opt correct" : chosen === k ? "opt wrong" : "opt") : chosen === k ? "opt selected" : "opt";
                return <button key={k} className={cls} disabled={chosen !== undefined || !!busy || answerBusy || !!quizResult} onClick={() => chooseAnswer(i, k)}><b>{["أ", "ب", "ج", "د"][k]}</b><span dir="auto">{o}</span></button>;
              })}
              {confidence[quiz.id + ":" + i] && <p className="small">{confidence[quiz.id + ":" + i] === "certain" ? tr("قبل التصحيح اخترت «واثق».", "Before grading you chose confident.") : tr("قبل التصحيح اخترت «متردد».", "Before grading you chose unsure.")}</p>}
              {quizResult && <div className="answer small" dir="auto">{quizResult.results[i].explanation}</div>}
            </article>
          ))}
          {answerBusy && <p className="muted small">{tr("بنحفظ إجابتك…", "Saving your answer…")}</p>}
        </section>
      )}

      {planOpen && (
        <section className="card stack">
          <b>📅 {tr("خطة من دروسك أنت", "A plan from YOUR lessons")}</b>
          <textarea className="input" rows={5} value={lessons} onChange={(e) => setLessons(e.target.value)} placeholder={tr("اكتب دروس المادة اللي عليك — كل درس في سطر", "One lesson per line")} />
          <label className="field"><span>{tr("ميعاد الامتحان", "Exam date")}</span><input className="input" type="date" value={examDate} min={toISODate(new Date())} onChange={(e) => setExamDate(e.target.value)} /></label>
          {plan && (
            <ol className="learn-plan">
              {plan.days.filter((d) => d.tasks.length).slice(0, 30).map((d) => (
                <li key={d.date}><b dir="ltr">{d.date}</b> {d.tasks.map((t) => (t.kind === "mock" ? tr("امتحان تجريبي", "Mock exam") : t.kind === "summary" ? tr("مراجعة ليلة الامتحان", "Exam-eve review") : `${t.kind === "learn" ? tr("ذاكر", "Learn") : tr("راجع", "Review")}: ${plan.names.get(t.topicId ?? "") ?? ""}`)).join(" · ")}</li>
              ))}
            </ol>
          )}
          {!plan && <span className="tiny muted">{tr("اكتب درسين على الأقل واختار الميعاد.", "Add at least two lessons and a date.")}</span>}
        </section>
      )}

      <section className="card stack">
        <b>💬 {tr("اسأل المدرّس في المادة دي", "Ask the tutor")}</b>
        <div className="chat">
          {chat.map((m, i) => <div key={i} className={`bubble ${m.role}`}><div className="bubble-text" dir="auto">{m.role === "assistant" ? <VisualText text={m.content} still /> : m.content}</div></div>)}
          {busy === "ask" && <div className="bubble assistant typing"><span /><span /><span /></div>}
        </div>
        <VoiceQuestion disabled={!!busy} onTranscript={(text) => setQ((previous) => [previous.trim(), text].filter(Boolean).join(" ").slice(0, 2000))} />
        <form className="composer" onSubmit={(e) => { e.preventDefault(); ask(); }}>
          <textarea className="input" rows={2} maxLength={2000} value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("اسأل أي حاجة في المادة…", "Ask anything…")} />
          <button className="btn primary" disabled={!q.trim() || !!busy || sharia}>{tr("اسأل", "Ask")}</button>
        </form>
      </section>
    </main>
  );
}
