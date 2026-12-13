import { useEffect, useRef, useState } from "react";
import { PLAN } from "../lib/config";
import { useT } from "./context";
import "./welcome-story.css";

/** How long each scene plays before the next one (the last one waits for the button). */
const SCENE_MS = 4200;

/**
 * «حكاية توقّع»: the welcome after signup as a short animated story (like Instagram stories, which every
 * student already knows how to use): who you are → your papers go in → the top topics come out → it
 * explains from your file → it walks with you to exam day → the promise and the price.
 * Plays by itself; tap = next (the start side = back), «تخطي» skips. Honest: no grade is promised.
 */
export function WelcomeStory({ name, onDone }: { name: string; onDone: () => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  const first = name.trim().split(/\s+/)[0] ?? "";
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const SCENES = 6;
  const last = i === SCENES - 1;

  useEffect(() => { const d = dialog.current; d?.showModal(); return () => d?.close(); }, []);
  useEffect(() => {
    if (last || paused) return;
    const t = window.setTimeout(() => setI((x) => Math.min(SCENES - 1, x + 1)), SCENE_MS);
    return () => clearTimeout(t);
  }, [i, last, paused]);

  const next = () => (last ? undefined : setI(i + 1));
  const back = () => setI(Math.max(0, i - 1));
  const tap = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    // The «start» side (right in Arabic) goes back, like turning a page.
    const startSide = ar ? x > 0.7 : x < 0.3;
    if (startSide) back(); else next();
  };

  const scenes = [
    // 1 · إنت مين؟
    <div className="ws-scene" key="you">
      <span className="ws-kicker">{tr(first ? `أهلًا يا ${first} 👋` : "أهلًا بيك 👋", first ? `Hi ${first} 👋` : "Welcome 👋")}</span>
      <h1>{tr("ورق كتير… ووقت قليل؟", "Lots of papers, little time?")}</h1>
      <div className="ws-pile" aria-hidden>
        {["📘", "📄", "📝", "🎙️", "📄", "📚", "🧾"].map((x, k) => <span key={k} style={{ ["--k" as string]: k }}>{x}</span>)}
        <i className="ws-clock">⏰</i>
      </div>
      <p>{tr("ملازم ومحاضرات وامتحانات قديمة، ومش عارف تبدأ منين. ده بالظبط اللي توقّع اتعمل علشانه.", "Notes, lectures, old exams, and no idea where to start. That's exactly what Tawaqqa is for.")}</p>
    </div>,
    // 2 · ورقك بيدخل
    <div className="ws-scene" key="in">
      <span className="ws-kicker">{tr("① ترفع اللي معاك", "① Upload what you have")}</span>
      <h1>{tr("توقّع بيقرا كل ورقك في دقايق", "Tawaqqa reads it all in minutes")}</h1>
      <div className="ws-core" aria-hidden>
        {["📘", "📄", "🎙️", "📝", "🧾", "📚"].map((x, k) => <span key={k} className="ws-fly" style={{ ["--k" as string]: k }}>{x}</span>)}
        <b className="ws-orb"><em>توقّع</em></b>
        <i className="ws-ring" /><i className="ws-ring r2" />
      </div>
      <p>{tr("الملزمة، المحاضرات، صور الصفحات، وامتحانات السنين اللي فاتت.", "Notes, lectures, page photos and past papers.")}</p>
    </div>,
    // 3 · الأهم بيطلع
    <div className="ws-scene" key="top">
      <span className="ws-kicker">{tr("② يطلعلك الأهم", "② The top topics come out")}</span>
      <h1>{tr("مترتب من امتحانات دكتورك إنت", "Ranked from your own examiner's papers")}</h1>
      <ul className="ws-bars">
        {[[tr("الكهربية التيارية", "Electric current"), 92, "🔥"], [tr("الحث الكهرومغناطيسي", "Induction"), 78, "⚡"], [tr("التيار المتردد", "AC circuits"), 61, "⚡"], [tr("الفيزياء الحديثة", "Modern physics"), 34, "💤"]].map(([n, p, ic], k) => (
          <li key={String(n)} style={{ ["--k" as string]: k, ["--p" as string]: `${p}%` }}>
            <span>{ic} {n}</span><i><b /></i><em dir="ltr">{p}%</em>
          </li>
        ))}
      </ul>
      <p>{tr("إيه اتكرر، وإيه ييجي غالبًا، وليه. فتذاكر الصح الأول.", "What repeats, what's likely, and why. Study the right things first.")}</p>
    </div>,
    // 4 · يشرحلك
    <div className="ws-scene" key="tutor">
      <span className="ws-kicker">{tr("③ يشرحلك من ملفك", "③ Explains from your file")}</span>
      <h1>{tr("مدرّس معاك 24 ساعة", "A tutor with you 24/7")}</h1>
      <div className="ws-chat" aria-hidden>
        <p className="me">{tr("مش فاهم قانون أوم 😩", "I don't get Ohm's law 😩")}</p>
        <p className="bot">{tr(`بص يا ${first || "بطل"}، على السبورة:`, `Look ${first || "champ"}, on the board:`)}</p>
        <div className="ws-board"><b dir="ltr">V = I × R</b><small>{tr("الجهد = التيار × المقاومة", "voltage = current × resistance")}</small></div>
      </div>
      <p>{tr("بالمصري، بالرسم والخطوات، ومن مذكرتك إنت مش من النت.", "In plain words, step by step, from your own notes.")}</p>
    </div>,
    // 5 · لحد الامتحان
    <div className="ws-scene" key="road">
      <span className="ws-kicker">{tr("④ يمشي معاك لحد الامتحان", "④ Walks you to exam day")}</span>
      <h1>{tr("كل يوم عارف تذاكر إيه", "Every day you know what to study")}</h1>
      <ol className="ws-road" aria-hidden>
        {[tr("النهارده", "Today"), tr("بكرة", "Tomorrow"), tr("الأسبوع ده", "This week"), tr("ليلة الامتحان", "Exam night")].map((d, k) => (
          <li key={d} style={{ ["--k" as string]: k }}><i>{k === 3 ? "🏁" : "✓"}</i><span>{d}</span></li>
        ))}
      </ol>
      <p>{tr("خطة على قد وقتك، وأسئلة زي امتحانك، وتشوف جاهزيتك بتزيد.", "A plan that fits your time, exam-style questions, and readiness you can see.")}</p>
    </div>,
    // 6 · الوعد والسعر
    <div className="ws-scene ws-final" key="promise">
      <span className="ws-kicker">{tr("🤝 وعدنا ليك", "🤝 Our promise")}</span>
      <h1>{tr("مش هنوعدك بدرجة… هنوعدك إنك تدخل الامتحان عارف تبدأ منين", "No grade promises: you'll walk in knowing where to start")}</h1>
      <div className="ws-ticket">
        <div className="ws-price">{PLAN.was > PLAN.egp && <s dir="ltr">{PLAN.was}</s>}<b dir="ltr">{PLAN.egp}</b><span>{tr("جنيه", "EGP")}<small>{tr("الترم كله", "whole term")}</small></span></div>
        <small>{tr("كل المواد · مرة واحدة · ومجاني تجرّب الأول", "Every subject · once · try free first")}</small>
        <span className="ws-refund">🛡️ {tr("مش عاجبك؟ فلوسك ترجعلك كاملة خلال 7 أيام", "Not for you? Full refund within 7 days")}</span>
      </div>
      <button type="button" className="btn primary block ws-go" onClick={onDone}>{tr("📤 يلا، ارفع أول مادة", "📤 Upload my first subject")}</button>
    </div>,
  ];

  return (
    <dialog
      ref={dialog}
      className="ws"
      aria-label={tr("اتعرّف على توقّع", "Meet Tawaqqa")}
      onCancel={(e) => { e.preventDefault(); onDone(); }}
      onClick={tap}
      onPointerDown={() => setPaused(true)}
      onPointerUp={() => setPaused(false)}
      onPointerLeave={() => setPaused(false)}
    >
      <div className="ws-top">
        <div className="ws-segs" role="progressbar" aria-valuemin={1} aria-valuemax={SCENES} aria-valuenow={i + 1}>
          {Array.from({ length: SCENES }, (_, k) => (
            <span key={k} className={k < i ? "done" : k === i ? "now" : ""}><i style={{ animationDuration: `${SCENE_MS}ms`, animationPlayState: paused ? "paused" : "running" }} /></span>
          ))}
        </div>
        {!last && <button type="button" className="ws-skip" onClick={() => setI(SCENES - 1)}>{tr("تخطّي", "Skip")}</button>}
      </div>
      {scenes[i]}
      {!last && <span className="ws-hint" aria-hidden>{tr("دوس علشان تكمّل ←", "Tap to continue →")}</span>}
    </dialog>
  );
}
