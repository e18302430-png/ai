import { useEffect, useMemo, useState } from "react";
import type { Level } from "../lib/examMastery";
import { STEPS, loadSession, saveSession, sessionMastery, workedExample, type SessionQ, type SessionState } from "../lib/studySession";
import type { RankedTopic, SavedAnalysis } from "../lib/types";
import { useT } from "./context";
import { trackStep } from "../lib/track";

/** Ch.24 — «جلسة الدرس»: ten small steps on one topic, no model call, resumes where the student left. */
export function StudySession({ item, tp, questions, mastery, onMastery, onClose }: {
  item: SavedAnalysis; tp: RankedTopic; questions: SessionQ[]; mastery: Level; onMastery: (m: Level) => void; onClose: () => void;
}) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const id = item.result.id;
  const [s, setS] = useState<SessionState>(() => loadSession(id, tp.id));
  const [shown, setShown] = useState(0);
  useEffect(() => { saveSession(id, tp.id, s.step >= STEPS.length - 1 ? null : s); }, [id, tp.id, s]);
  useEffect(() => { trackStep("session", "open"); }, []);
  useEffect(() => {
    if (s.step >= 1) trackStep("session", "start");
    if (s.step >= STEPS.indexOf("mastery")) trackStep("session", "done");
  }, [s.step]);
  const ex = useMemo(() => workedExample(item, tp), [item, tp]);
  const q1 = questions[0];
  const q2 = questions[1] ?? questions[0];
  const step = STEPS[Math.min(s.step, STEPS.length - 1)];
  const isRight1 = (x: SessionState) => (q1 ? x.first === q1.correct : x.first === 1);
  // Steps with nothing to show are skipped when moving on (never inside render).
  const skip = (k: string, x: SessionState) => (k === "example" && !ex) || (k === "fix" && isRight1(x)) || (k === "retest" && !q1);
  const go = (patch: Partial<SessionState> = {}) => setS((x) => {
    const m = { ...x, ...patch };
    let n = x.step + 1;
    while (n < STEPS.length - 1 && skip(STEPS[n], m)) n++;
    return { ...m, step: n };
  });
  const points = tp.key_points.slice(0, 4);
  const right1 = isRight1(s);
  const right2 = q2 ? s.second === q2.correct : undefined;

  // A plain render helper (not a component): no remount on every render.
  const renderQ = (q: SessionQ, pick: (i: number) => void) => (
    <div className="stack" style={{ gap: 6 }}>
      <b dir="auto">{q.prompt}</b>
      {q.options.map((o, i) => <button key={i} className="btn ghost" style={{ justifyContent: "flex-start" }} onClick={() => pick(i)} dir="auto">{o}</button>)}
    </div>
  );

  let body: React.ReactNode;
  switch (step) {
    case "goal":
      body = <><p>🎯 {tr(`هدف الجلسة: تفهم «${tp.name}» وتجاوب عليه سؤالين صح. حوالي ١٠ دقايق.`, `Goal: understand "${tp.name}" and get two questions right. About 10 minutes.`)}</p><button className="btn primary" onClick={() => go()}>{tr("يلا", "Start")}</button></>;
      break;
    case "recall":
      body = <><p>🧠 {tr("قبل ما تقرا: غمّض وقول لنفسك ٣ حاجات فاكرها عن الدرس ده. مش مهم تكون صح.", "Before reading: close your eyes and name 3 things you remember about it. Wrong is fine.")}</p><button className="btn primary" onClick={() => go()}>{tr("فكّرت ✓", "Done ✓")}</button></>;
      break;
    case "explain":
      body = points.length ? <>
        <p className="small muted">📖 {tr(`نقطة ${shown + 1} من ${points.length}`, `Point ${shown + 1} of ${points.length}`)}</p>
        <p dir="auto"><b>{points[shown]}</b></p>
        {shown < points.length - 1 ? <button className="btn primary" onClick={() => setShown(shown + 1)}>{tr("فهمت، اللي بعدها", "Got it, next")}</button> : <button className="btn primary" onClick={() => go()}>{tr("فهمت ✓", "Got it ✓")}</button>}
      </> : <><p>📖 {tr("مفيش نقط مكتوبة للدرس ده في التحليل — اسأل المدرّس يشرحهولك من تبويب «اسأل».", "No key points saved for this topic — ask the tutor.")}</p><button className="btn primary" onClick={() => go()}>{tr("كمّل", "Continue")}</button></>;
      break;
    case "example":
      body = ex ? <><p>✍️ {tr("مثال محلول:", "Worked example:")}</p><p dir="auto"><b>{ex.q}</b></p><details><summary>{tr("وريني الحل", "Show the answer")}</summary><p dir="auto">{ex.a}</p></details><button className="btn primary" onClick={() => go()}>{tr("كمّل", "Continue")}</button></>
        : null;
      break;
    case "question":
      body = q1 ? <><p>📝 {tr("سؤال:", "Question:")}</p>{renderQ(q1, (i) => go({ first: i }))}</>
        : <><p>📝 {tr("جاوب في دماغك:", "Answer in your head:")} <b dir="auto">{tp.likely_question_forms[0] ?? tp.name}</b></p><div className="row" style={{ gap: 8 }}><button className="btn primary" onClick={() => go({ first: 1 })}>{tr("عرفتها", "I knew it")}</button><button className="btn" onClick={() => go({ first: 0 })}>{tr("لسه", "Not yet")}</button></div></>;
      break;
    case "check":
      body = <><p>{right1 ? `✅ ${tr("صح!", "Right!")}` : `❌ ${tr("مش المرة دي.", "Not this time.")}`}{q1 && !right1 ? ` ${tr("الإجابة:", "Answer:")} ${q1.options[q1.correct]}` : ""}</p><button className="btn primary" onClick={() => go()}>{tr("كمّل", "Continue")}</button></>;
      break;
    case "fix":
      body = <><p>🛠️ {tr("ليه:", "Why:")}</p><p dir="auto">{q1?.explain || points.join(" · ") || tp.why}</p><button className="btn primary" onClick={() => go()}>{tr("فهمت غلطتي", "I see my mistake")}</button></>;
      break;
    case "retest":
      body = <><p>🔁 {tr(questions[1] ? "سؤال تاني على نفس الدرس:" : "نفس السؤال تاني — من دماغك:", questions[1] ? "Another question on it:" : "Same question again — from memory:")}</p>{q2 && renderQ(q2, (i) => go({ second: i }))}</>;
      break;
    case "mastery": {
      const answers = q1 ? [right1, ...(right2 === undefined ? [] : [right2])] : [];
      const next: Level = q1 ? sessionMastery(mastery, tp.id, answers) : right1 ? (Math.max(mastery, 1) as Level) : 0;
      body = <><p>📊 {q1 ? tr(`جاوبت ${answers.filter(Boolean).length} من ${answers.length} صح.`, `${answers.filter(Boolean).length}/${answers.length} right.`) : ""} {tr(next === 2 ? "الدرس ده بقى قوي عندك ✅" : next === 1 ? "ماشي فيه، محتاج تدريب كمان 🟡" : "محتاج شرح تاني — ولا يهمك 🔴", next === 2 ? "Strong now ✅" : next === 1 ? "Getting there 🟡" : "Needs another explanation 🔴")}</p>
        <button className="btn primary" onClick={() => { if (next !== mastery) onMastery(next); go(); }}>{tr("سجّل وكمّل", "Save and continue")}</button></>;
      break;
    }
    default:
      body = <><p>➡️ {tr("خلصت الجلسة 👏 الخطوة الجاية مكتوبة فوق في «خطوتك الجاية».", "Session done 👏 Your next step is at the top.")}</p><button className="btn primary" onClick={() => { saveSession(id, tp.id, null); onClose(); }}>{tr("تمام", "Done")}</button></>;
  }

  return (
    <section className="card stack study-session" aria-label={tr("جلسة الدرس", "Lesson session")} style={{ gap: 10 }}>
      <div className="row between wrap" style={{ gap: 8 }}>
        <b>🎯 {tr("جلسة الدرس", "Lesson session")} · {s.step + 1}/{STEPS.length}</b>
        <button className="link-btn" onClick={onClose}>{tr("اخرج وكمّل بعدين", "Leave, resume later")}</button>
      </div>
      <div className="heat"><span style={{ width: `${((s.step + 1) / STEPS.length) * 100}%`, background: "var(--brand)" }} /></div>
      {body}
    </section>
  );
}
