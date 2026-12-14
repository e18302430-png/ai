import { arCount } from "../lib/arCount";
import { useState } from "react";
import { trackMark } from "../lib/markHistory";
import { backtest, examPath, marksBank, whereFrom, whyMarks, type MarkLesson } from "../lib/marks";
import { nextStep, type StepTab } from "../lib/nextStep";
import type { SavedAnalysis } from "../lib/types";
import type { Tab } from "../screens/Result";
import { useT } from "./context";
import "./exam-path.css";

/** Opens the tutor already teaching this lesson. */
function teach(topic: string, how: "explain" | "podcast" = "explain") {
  try {
    sessionStorage.setItem("tawaqqa.tutorStart", how);
    sessionStorage.setItem("tawaqqa.tutorTopic", topic);
  } catch { /* opens anyway */ }
}

interface Action { emoji: string; title: string; why: string; cta: string; marks?: number; minutes?: number; doctor?: boolean; go: () => void; doneWhen?: string; then?: string }

/**
 * «مسار الامتحان» — the home of one subject, built to be understood in 3 seconds:
 *   1. 💰 بنك الدرجات: your expected mark now, your goal, the marks still on the table.
 *   2. ⚡ الخطوة الجاية: ONE big button, with how many marks it buys and how long it takes.
 *   3. The five stations from upload to exam day — where you are, what's left.
 *   4. The most valuable lessons, priced in marks.
 */
export function ExamPath({ item, onOpen, home }: { item: SavedAnalysis; onOpen: (tab: Tab) => void; /** «النهارده» on the home page: the next step first and big, the rest short and folded. */ home?: boolean }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const tr = (x: string, y: string) => (ar ? x : y);
  const bank = marksBank(item);
  const path = examPath(item, lang);
  const step = nextStep(item, lang);
  const [allLessons, setAllLessons] = useState(false);
  const [why, setWhy] = useState<string | null>(null);
  // «درجتك بتطلع»: today's mark is saved once a day; the home card shows how far it moved.
  const [move] = useState(() => (home ? trackMark(item.result.meta.subject, bank.now) : null));
  const best = bank.lessons[0];
  const proof = backtest(item.result);
  const fromBank = item.result.bankUsed ?? [];
  const papersN = item.result.examPapers?.length ?? 0;
  const here = path.stations[path.current];

  const lesson = (l: MarkLesson): Action => ({
    emoji: l.doctor ? "⭐" : "🧑‍🏫",
    title: tr(`ذاكر «${l.topic.name}»`, `Study "${l.topic.name}"`),
    why: l.doctor ? tr("الدكتور قال عليه مهم، وهو أغلى درس عندك دلوقتي.", "The doctor stressed it — your most valuable lesson now.") : tr("أغلى درس عندك دلوقتي: أكتر درجات في أقل وقت.", "Your most valuable lesson: most marks for the least time."),
    cta: tr("ابدأ الدرس", "Start the lesson"),
    marks: l.marks, minutes: l.minutes, doctor: l.doctor,
    doneWhen: tr("تجاوب سؤال المدرّس في آخر الدرس صح", "You answer the tutor's check question right"),
    then: tr("الدرس الغالي اللي بعده", "The next most valuable lesson"),
    go: () => { teach(l.topic.name); onOpen("tutor"); },
  });
  const fromStep = (): Action => ({ emoji: step.emoji, title: step.title, why: step.why, cta: step.cta, minutes: step.minutes, doneWhen: step.doneWhen, then: step.then, go: () => onOpen(step.tab as StepTab as Tab) });

  // Time-critical steps (exam eve, mock week, missing date, due cards once reviewing started) win; otherwise follow the path.
  const action: Action =
    ["lastnight", "mock", "date"].includes(step.id) || (step.id === "cards" && Object.keys(item.srs ?? {}).length > 0) ? fromStep()
    : here.id === "map" ? { emoji: "🔮", title: tr("شوف الأكتر احتمالًا وقيّم نفسك", "See what's coming and rate yourself"), why: tr("دقيقتين: تعلّم على كل درس ضعيف/متوسط/قوي، وبعدها كل حاجة تتظبط عليك.", "Two minutes: mark each lesson weak/ok/strong and everything adapts to you."), cta: tr("افتح الخريطة", "Open the map"), minutes: 2, doneWhen: tr("تقيّم نفسك في الدروس", "You rate yourself on the lessons"), then: tr("أغلى درس عندك", "Your most valuable lesson"), go: () => onOpen("map") }
    : here.id === "learn" && best ? lesson(best)
    : here.id === "test" ? { emoji: "📝", title: tr("امتحان تجريبي بأسلوب الدكتور", "A mock in the examiner's style"), why: tr("ذاكرت الدروس الغالية — دلوقتي اختبر نفسك وشوف مستواك الحقيقي.", "You've studied the key lessons — now test yourself."), cta: tr("ابدأ الامتحان", "Start the mock"), minutes: item.result.mock_exam.duration_minutes || undefined, doneWhen: tr("تسلّم الامتحان كله بالوقت", "You submit the full timed mock"), then: tr("راجع الأسئلة اللي غلطت فيها بس", "Review only what you missed"), go: () => onOpen("exam") }
    : here.id === "ready" && (bank.days ?? 99) <= 2 ? { emoji: "🌙", title: tr("ورقة ليلة الامتحان", "The night-before sheet"), why: tr("كل المهم في صفحة واحدة، بالترتيب.", "Everything that matters on one page."), cta: tr("افتحها", "Open it"), minutes: 30, doneWhen: tr("تقرا الورقة كلها مرة", "You read the whole sheet once"), then: tr("نوم بدري", "Sleep early"), go: () => onOpen("summary") }
    : best ? lesson(best) : fromStep();

  const goal = bank.goal;
  const met = goal !== null && bank.now >= goal;
  const shown = allLessons ? bank.lessons.slice(0, 8) : bank.lessons.slice(0, 3);

  const bankEl = (
      <>
      {/* 1 · 💰 بنك الدرجات */}
      <section className="ep-bank" aria-label={tr("بنك الدرجات", "Marks bank")}>
        <div className="ep-bank-top">
          <span className="ep-kicker">💰 {tr("بنك الدرجات", "Marks bank")}{bank.days !== null && bank.days >= 0 ? ` · ⏳ ${tr(`فاضل ${arCount(bank.days, "day")}`, `${bank.days} days left`)}` : ""}</span>
          <div className="ep-score">
            <b>{bank.now}</b><span>/100</span>
            <small>{tr("مؤشر استعدادك دلوقتي (تقدير من مذاكرتك، مش درجة امتحان)", "your readiness now (an estimate, not an exam mark)")}</small>
          </div>
        </div>
        <div className="ep-meter" role="img" aria-label={tr(`مؤشر استعدادك ${bank.now} من 100${goal !== null ? `، وهدفك ${goal}` : ""}`, `${bank.now}/100${goal !== null ? `, goal ${goal}` : ""}`)}>
          <i className="ep-fill" style={{ width: `${bank.now}%` }} />
          {goal !== null && <em className={met ? "ep-goal met" : "ep-goal"} style={{ insetInlineStart: `${goal}%` }}><span>🎯 {goal}</span></em>}
        </div>
        <p className="ep-bank-line">
          {met ? tr(`🎉 وصلت هدفك! فيه كمان ${bank.available} درجة لو حبيت تعلّي.`, `🎉 Goal reached! ${bank.available} more marks available.`)
            : bank.available <= 0 ? tr("إنت قوي في كل الدروس — حافظ عليها بالمراجعة.", "Strong everywhere — keep it with reviews.")
            : goal !== null && bank.toGoal.reachable ? tr(`فاضلك ${goal - bank.now} درجة لهدفك — في ${bank.toGoal.count} ${bank.toGoal.count === 1 ? "درس" : "دروس"} بس (حوالي ${fmtMin(bank.toGoal.minutes, ar)}).`, `${goal - bank.now} marks to your goal — just ${bank.toGoal.count} lessons (~${fmtMin(bank.toGoal.minutes, ar)}).`)
            : tr(`فيه ${bank.available} درجة مستنياك في الدروس اللي لسه مش قوي فيها.`, `${bank.available} marks are waiting in lessons you're not strong in yet.`)}
        </p>
        {(proof || fromBank.length > 0 || papersN < 2) && (
          <div className="ep-proof">
            {proof && <span>🎯 {tr(`جرّبنا التوقع على امتحاناتك القديمة: لو ذاكرت أهم ${proof.k} دروس بس، كان هيغطي `, `Tested on your past papers: studying just the top ${proof.k} lessons would have covered `)}<b><bdi dir="ltr">{proof.pct}%</bdi></b>{tr(" من درجات الامتحان — من غير ما يشوفه.", " of the marks — without seeing the paper.")}</span>}
            {fromBank.length > 0 && <span>🔎 {tr(`ضفنا ${fromBank.length} ${fromBank.length === 1 ? "امتحان" : "امتحانات"} لنفس المادة من بنك الدفعة`, `Added ${fromBank.length} same-subject paper(s) from the batch bank`)}{fromBank.some((b) => b.sameProfessor) ? tr(` (${fromBank.filter((b) => b.sameProfessor).length} لنفس الدكتور)`, ` (${fromBank.filter((b) => b.sameProfessor).length} by your professor)`) : ""}.</span>}
            {papersN < 2 && <span>💡 {tr("كل امتحان سنة فاتت بترفعه بيعلّي الدقة — ومن تاني امتحان هنقيسهالك بالأرقام.", "Every past paper you add sharpens it — from the 2nd paper we measure it for you.")}</span>}
          </div>
        )}
      </section>
      </>
  );
  const nextEl = (
      <>
      {/* 2 · ⚡ الخطوة الجاية — one button */}
      <section className="ep-next" aria-label={tr("الخطوة الجاية", "Next step")}>
        <span className="ep-next-emoji" aria-hidden>{action.emoji}</span>
        <div className="ep-next-body">
          <span className="ep-kicker">⚡ {tr("الخطوة الجاية", "Next step")}</span>
          <b dir="auto">{action.title}</b>
          <span className="ep-why">{action.why}</span>
          {(action.marks || action.minutes) && (
            <span className="ep-tags">
              {action.marks ? <span className="ep-plus"><bdi dir="ltr">+{action.marks}</bdi> {tr("درجة", "marks")}</span> : null}
              {action.minutes ? <span>⏱️ {fmtMin(action.minutes, ar)}</span> : null}
              {action.doctor ? <span className="ep-doc">⭐ {tr("الدكتور قال مهم", "Doctor said")}</span> : null}
            </span>
          )}
          {action.doneWhen && (
            <span className="ep-tags ep-done">
              <span>✅ {tr("تخلص لما ", "Done when ")}{action.doneWhen}</span>
              {action.then ? <span>➡️ {tr("بعدها: ", "Then: ")}{action.then}</span> : null}
            </span>
          )}
        </div>
        <button className="btn primary ep-go" onClick={action.go}>{action.cta} ←</button>
      </section>
      </>
  );
  const pathEl = (
      <>
      {/* 3 · The five stations */}
      <section className="ep-path" aria-label={tr("مسار الامتحان", "Exam path")}>
        <h2>🗺️ {tr("مسارك لحد الامتحان", "Your path to the exam")} <small>{tr(`محطة ${path.current + 1} من ${path.stations.length}`, `Station ${path.current + 1} of ${path.stations.length}`)}</small></h2>
        <ol>
          {path.stations.map((s, i) => (
            <li key={s.id} data-state={s.state} aria-current={s.state === "now" ? "step" : undefined}>
              <span className="ep-dot" aria-hidden>{s.state === "done" ? "✓" : i + 1}</span>
              <div>
                <b>{s.icon} {s.title}</b>
                <small>{s.line}</small>
              </div>
              {s.state === "now" && <span className="ep-here">{tr("إنت هنا", "You're here")}</span>}
            </li>
          ))}
        </ol>
      </section>
      </>
  );
  const lessonsEl = (
      <>
      {/* 4 · The most valuable lessons, priced in marks */}
      {bank.lessons.length > 0 && (
        <section className="ep-lessons" aria-label={tr("أغلى الدروس", "Most valuable lessons")}>
          <h2>{home ? <>📖 {tr("ذاكر النهارده", "Study today")} <small>{tr("الأهم الأول · كل درس بيكسّبك كام درجة", "Most valuable first · marks each lesson earns")}</small></> : <>💎 {tr("أغلى الدروس عندك", "Your most valuable lessons")} <small>{tr("كل درس بيكسّبك كام درجة", "marks each lesson earns you")}</small></>}</h2>
          <ul>
            {shown.map((l, i) => (
              <li key={l.topic.id}>
                <button onClick={() => { teach(l.topic.name); onOpen("tutor"); }}>
                  <span className="ep-rank" aria-hidden>{i + 1}</span>
                  <span className="ep-l-name" dir="auto">{l.topic.name}{l.doctor && <i title={tr("الدكتور قال مهم", "Doctor said")}> ⭐</i>}</span>
                  <span className="ep-l-meta"><b dir="ltr">+{l.marks}</b><small>{fmtMin(l.minutes, ar)}</small></span>
                </button>
                <div className="ep-l-sub">
                  {whereFrom(l.topic) && <span className="ep-from" dir="auto">📄 {whereFrom(l.topic)}</span>}
                  <button type="button" className="ep-why-btn ep-pod-btn" onClick={() => { teach(l.topic.name, "podcast"); onOpen("tutor"); }}>
                    🎙️ {tr("اسمعها بودكاست", "Listen as a podcast")}
                  </button>
                  <button type="button" className="ep-why-btn" aria-expanded={why === l.topic.id} onClick={() => setWhy(why === l.topic.id ? null : l.topic.id)}>
                    {tr(`ليه +${l.marks} درجة؟`, `Why +${l.marks}?`)} {why === l.topic.id ? "▴" : "▾"}
                  </button>
                </div>
                {why === l.topic.id && (
                  <ul className="ep-why">
                    {whyMarks(item.result, l, ar).map((w, k) => <li key={k} dir="auto">{w}</li>)}
                  </ul>
                )}
              </li>
            ))}
          </ul>
          {bank.lessons.length > 3 && <button className="link-btn small" onClick={() => setAllLessons(!allLessons)}>{allLessons ? tr("أقل", "Less") : tr(`شوف ${Math.min(8, bank.lessons.length) - 3} كمان`, `${Math.min(8, bank.lessons.length) - 3} more`)}</button>}
        </section>
      )}
      </>
  );

  if (home) {
    // 3 seconds to understand: what to do now (one button) → where I stand (one line) → 3 lessons. The rest folds.
    return (
      <div className="ep ep-home">
        {nextEl}
        <section className="ep-mini" aria-label={tr("مؤشر استعدادك", "Your readiness")}>
          <div className="ep-mini-top">
            <span>{tr("مؤشر استعدادك", "Readiness")} <b>{bank.now}</b><small>/100</small>{move && move.delta !== 0 && <em className={move.delta > 0 ? "ep-up" : "ep-down"} title={tr(`من ${move.since} يوم`, `in ${move.since} days`)}><bdi dir="ltr">{move.delta > 0 ? `↑ +${move.delta}` : `↓ ${move.delta}`}</bdi> {tr(move.since >= 7 ? "الأسبوع ده" : `في ${move.since} ${move.since === 1 ? "يوم" : "أيام"}`, move.since >= 7 ? "this week" : `in ${move.since}d`)}</em>}</span>
            {goal !== null && <span>🎯 {tr("هدفك", "Goal")} <b>{goal}</b></span>}
            {bank.days !== null && bank.days >= 0 && <span>⏳ {tr(arCount(bank.days, "day"), `${bank.days} days`)}</span>}
          </div>
          <div className="ep-meter slim"><i className="ep-fill" style={{ width: `${bank.now}%` }} />{goal !== null && <em className={met ? "ep-goal met" : "ep-goal"} style={{ insetInlineStart: `${goal}%` }} />}</div>
          <small className="ep-mini-line">{tr(`🗺️ محطة ${path.current + 1} من ${path.stations.length}: ${here.title}`, `🗺️ Station ${path.current + 1} of ${path.stations.length}: ${here.title}`)}</small>
        </section>
        {lessonsEl}
        <details className="ep-fold">
          <summary>{tr("📊 التفاصيل: بنك الدرجات ومسارك لحد الامتحان", "📊 Details: marks bank and your path")}</summary>
          <div className="ep">{bankEl}{pathEl}</div>
        </details>
      </div>
    );
  }
  return <div className="ep">{bankEl}{nextEl}{pathEl}{lessonsEl}</div>;
}

function fmtMin(m: number, ar: boolean) {
  if (m < 60) return ar ? `${m} دقيقة` : `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return ar ? `${h} ساعة${r ? ` و${r} د` : ""}` : `${h}h${r ? ` ${r}m` : ""}`;
}
