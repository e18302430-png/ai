import { useEffect, useState } from "react";
import { useT } from "./context";
import type { SavedAnalysis } from "../lib/types";
import type { Exam } from "../lib/schedule";
import type { Tab } from "../screens/Result";
import { choosePlan, OFFER_SHORT_PLANS, PLAN, SHORT_PLANS } from "../lib/config";
import { ParentInvite } from "./ParentInvite";

/**
 * «🚨 غرفة طوارئ ليلة الامتحان»: in the 48 hours before an exam, Home leads with a countdown, the very-likely
 * topics not mastered yet (most likely first) and a timed mock exam. Telegram adds a quick question every 4 h.
 */
export function ExamRush({ items, exams, onOpen, paid = true, onUpgrade }: { items: SavedAnalysis[]; exams: Exam[]; onOpen: (id: string, tab?: Tab) => void; paid?: boolean; onUpgrade?: () => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(id); }, []);
  // 72 h: the exam-night pass is the moment a student actually pays («🚨 وضع الطوارئ»).
  const H48 = 72 * 3_600_000;
  const dates = [
    ...exams.map((e) => ({ subject: e.subject, at: new Date(e.exam_at).getTime() })),
    ...items.map((x) => ({ subject: x.result.meta.subject, at: new Date(`${x.examDate || x.result.meta.examDate}T09:00:00`).getTime() })),
  ].filter((d) => Number.isFinite(d.at) && d.at > now && d.at - now <= H48).sort((a, b) => a.at - b.at);
  const soon = dates[0];
  if (!soon) return null;
  const item = items.find((x) => x.result.meta.subject === soon.subject);
  const left = soon.at - now;
  const h = Math.floor(left / 3_600_000);
  const m = Math.floor((left % 3_600_000) / 60_000);
  const todo = item ? [...item.result.topics].filter((t) => (item.mastery[t.id] ?? 0) < 2).sort((a, b) => b.probability - a.probability).slice(0, 10) : [];
  const done = item ? item.result.topics.filter((t) => (item.mastery[t.id] ?? 0) === 2).length : 0;
  return (
    <section className="card rush-card" aria-label={ar ? "غرفة الطوارئ" : "Exam emergency room"}>
      <div className="rush-head">
        <b>🚨 {ar ? "غرفة الطوارئ" : "Emergency room"} — {soon.subject}</b>
        <span className="rush-clock" dir="ltr">{h}:{String(m).padStart(2, "0")}</span>
      </div>
      <small className="muted">{ar ? `فاضل ${h} ساعة و${m} دقيقة. ركّز في دول بس — مترتبين من الأكتر احتمالًا.` : `${h}h ${m}m left. Focus only on these — most likely first.`}</small>
      {!paid && onUpgrade && (
        <div className="rush-pass">
          <b>🚨 {ar ? "افتح وضع الطوارئ لامتحانك" : "Unlock emergency mode for this exam"}</b>
          <small>{ar ? "كل المواضيع المتوقعة، والامتحان التجريبي بالإجابات، والمدرّس من غير حد… لحد ما تخلّص الامتحان." : "Every likely topic, the mock exam with answers and the tutor without limits, until your exam."}</small>
          <button className="btn primary block" onClick={() => { choosePlan(OFFER_SHORT_PLANS ? SHORT_PLANS[0].code : PLAN.code); onUpgrade(); }}>
            {OFFER_SHORT_PLANS ? (ar ? `افتحه بـ${SHORT_PLANS[0].egp} جنيه بس` : `Unlock for EGP ${SHORT_PLANS[0].egp}`) : (ar ? `افتح كل موادك للترم كله بـ${PLAN.egp} جنيه` : `Unlock every subject for the term — EGP ${PLAN.egp}`)}
          </button>
          {ar && <ParentInvite compact where="rush" />}
        </div>
      )}
      {item ? (
        <>
          {todo.length ? (
            <ol className="rush-list">
              {todo.map((t) => (
                <li key={t.id}><button className="link-btn" onClick={() => onOpen(item.result.id, "map")}>{t.name}</button> <small>{Math.round(t.probability * 100)}%</small></li>
              ))}
            </ol>
          ) : <p>👏 {ar ? "قفلت كل المواضيع! راجع ملخص ليلة الامتحان واعمل امتحان تجريبي." : "All topics mastered! Review the summary and take a mock exam."}</p>}
          <small className="muted">✅ {ar ? `قفلت ${done} من ${item.result.topics.length}` : `${done}/${item.result.topics.length} mastered`}</small>
          <div className="row wrap" style={{ gap: 8 }}>
            <button className="btn primary" onClick={() => onOpen(item.result.id, "exam")}>⏱️ {ar ? "امتحان تجريبي بالوقت" : "Timed mock exam"}</button>
            <button className="btn" onClick={() => onOpen(item.result.id, "summary")}>🌙 {ar ? "ملخص ليلة الامتحان" : "Night-before summary"}</button>
          </div>
        </>
      ) : <p className="small">{ar ? "ارفع مادة الامتحان ده عشان نطلعلك أهم المواضيع." : "Upload this subject's material to get the top topics."}</p>}
    </section>
  );
}
