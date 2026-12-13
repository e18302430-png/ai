import { lazy, Suspense, useEffect, useRef, useState } from "react";
import "./tech-band.css";

/** Turn off to hide the «🧠 جوّه توقّع» section on the landing page. */
export const TECH_BAND = true;

const Chalkboard = lazy(() => import("../../ui/Chalkboard").then((m) => ({ default: m.Chalkboard })));

const DEMO_AR = String.raw`📋 السبورة
# قانون أوم في 3 خطوات
1. المعطيات من المسألة:
$$ R = 10\,\Omega, \quad I = 2\,\text{A} $$
2. القانون:
$$ V = I \times R $$
3. نعوّض:
$$ V = 2 \times 10 = 20\,\text{V} $$
✅ فرق الجهد = 20 فولت
لو التيار بقى الضعف، الجهد هيبقى كام؟`;
const DEMO_EN = String.raw`📋 Board
# Ohm's law in 3 steps
1. Given:
$$ R = 10\,\Omega, \quad I = 2\,\text{A} $$
2. The law:
$$ V = I \times R $$
3. Substitute:
$$ V = 2 \times 10 = 20\,\text{V} $$
✅ V = 20 volts
If the current doubles, what is V?`;

/**
 * «🧠 جوّه توقّع» (landing intro): how far the platform goes, honestly — a 4-stage pipeline (reads your files →
 * ranks topics from your teacher's exams → keeps them in your subject's brain → explains on a smart board),
 * a live smart-board demo, and the study methods behind it. No numbers, no promised grades.
 */
export function TechBand({ ar, onStart }: { ar: boolean; onStart: () => void }) {
  const tr = (a: string, e: string) => (ar ? a : e);
  const ref = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setSeen(true); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setSeen(true); io.disconnect(); } }, { rootMargin: "120px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const flow = [
    { i: "📄", a: "بيقرا ملفاتك", sa: "PDF، صور، ملازم، امتحانات قديمة", e: "Reads your files", se: "PDFs, photos, notes, past exams" },
    { i: "🎯", a: "بيرتّب المواضيع", sa: "من امتحانات مدرّسك أنت: الأهم الأول", e: "Ranks the topics", se: "From your teacher's own exams" },
    { i: "🧠", a: "بيحفظها في مخ مادتك", sa: "ويرد عليك من كلام ملفك بالنص", e: "Keeps them in your subject's brain", se: "Answers quote your own file" },
    { i: "📋", a: "بيشرحلك على سبورة ذكية", sa: "خطوة خطوة، والمعادلات مكتوبة صح", e: "Explains on a smart board", se: "Step by step, real equations" },
  ];
  const methods = [
    { i: "🔁", a: "الاسترجاع النشط", sa: "أسئلة وإنت بتذاكر بدل القراية وبس، ودي من أقوى طرق المذاكرة في أبحاث التعلّم.", e: "Active recall", se: "Questions while you study, not just re-reading: one of the strongest methods in learning research." },
    { i: "🎓", a: "اشرحها إنت (فاينمان)", sa: "تشرح بكلامك، والمدرّس يصححلك ويوريك الثغرات.", e: "Teach it back (Feynman)", se: "You explain, the tutor shows the gaps." },
    { i: "🧭", a: "وصّلني للإجابة (سقراط)", sa: "أسئلة صغيرة لحد ما توصل للحل بنفسك فيثبت.", e: "Guided questions (Socratic)", se: "Small questions until you get there yourself." },
    { i: "🗓️", a: "التكرار المتباعد", sa: "بطاقات بترجعلك في الوقت اللي كنت هتنسى فيه.", e: "Spaced repetition", se: "Cards come back right before you'd forget." },
  ];
  return (
    <section className="tch" ref={ref} aria-label={tr("جوّه توقّع", "Inside Tawaqqa")}>
      <div className="tch-wrap">
        <span className="tch-kicker"><i aria-hidden />{tr("🧠 جوّه توقّع", "🧠 Inside Tawaqqa")}</span>
        <h2 className="tch-h">
          {tr("مش شات وخلاص…", "Not just a chatbot…")}
          <em>{tr("ده مخ بيذاكر مادتك إنت، ويشرحهالك لحد ما تفهم.", "a brain that studies YOUR material and explains until it clicks.")}</em>
        </h2>

        <ol className={`tch-flow${seen ? " in" : ""}`}>
          {flow.map((x, k) => (
            <li key={x.a} style={{ ["--k" as string]: k }}>
              <span className="tch-node" aria-hidden>{x.i}</span>
              <b>{tr(x.a, x.e)}</b>
              <small>{tr(x.sa, x.se)}</small>
            </li>
          ))}
        </ol>

        <div className="tch-demo">
          <div className="tch-demo-copy">
            <b>{tr("📋 السبورة الذكية، شوفها شغالة:", "📋 The smart board, live:")}</b>
            <span>{tr("بتتكتب خطوة خطوة، والإجابة متخبية لحد ما تفكر فيها، وفي الآخر سؤال يتأكد إنك فهمت.", "Written step by step, the answer hidden until you think, and a check question at the end.")}</span>
            <small>{tr("مثال توضيحي", "Illustration")}</small>
          </div>
          <div className="tch-board">
            {seen ? <Suspense fallback={<div className="tch-ph" />}><Chalkboard text={ar ? DEMO_AR : DEMO_EN} live follow={false} lang={ar ? "ar" : "en"} /></Suspense> : <div className="tch-ph" />}
          </div>
        </div>

        <h3 className="tch-h3">{tr("وإزاي ده بيساعدك تنجح؟ بطرق مذاكرة مثبتة علميًا:", "How does it help you pass? Proven study methods:")}</h3>
        <ul className="tch-methods">
          {methods.map((x, k) => (
            <li key={x.a} style={{ ["--k" as string]: k }}>
              <span aria-hidden>{x.i}</span>
              <b>{tr(x.a, x.e)}</b>
              <small>{tr(x.sa, x.se)}</small>
            </li>
          ))}
        </ul>
        <p className="tch-honest">{tr("مش هنوعدك بدرجة. هنوعدك إن وقتك يروح على اللي بيتسأل فعلًا، وإنك تفهم بدل ما تحفظ.", "We don't promise a grade. We promise your time goes to what's actually asked, and that you understand instead of memorising.")}</p>
        <button type="button" className="tch-go" onClick={onStart}>{tr("📤 جرّب على مادتك", "📤 Try it on your material")}</button>
      </div>
    </section>
  );
}
