import { useEffect, useRef, useState } from "react";
import { useT } from "./context";
import { PLAN } from "../lib/config";
import "./welcome-tour.css";
import { WelcomeStory } from "./WelcomeStory";

/** The animated story (on) or the older four slides (off). */
export const WELCOME_STORY = true;

/** Turn off to go back to the old flow (straight to «ارفع موادك»). Nothing else depends on it. */
export const PROMISE_INTRO = false; // Students said «مش عارف أستخدمها»: straight to the upload (expert 30). Kept, just off.
const KEY = "tawaqqa.promise.v1";

export function promiseSeen(id: string | null | undefined): boolean {
  try { return localStorage.getItem(`${KEY}:${id ?? "local"}`) === "1"; } catch { return true; }
}
export function markPromiseSeen(id: string | null | undefined): void {
  try { localStorage.setItem(`${KEY}:${id ?? "local"}`, "1"); } catch { /* private mode */ }
}

/**
 * «اتعرّف على توقّع»: four short screens shown once, right after signup and before the first upload.
 * What it does · how it helps · why not just ChatGPT · the promise. Four taps, then the upload screen.
 * Claims stay honest: no grade promises, the refund matches the landing page (7 days, once per student).
 */
export function PromiseIntro({ name, onDone }: { name: string; onDone: () => void }) {
  return WELCOME_STORY ? <WelcomeStory name={name} onDone={onDone} /> : <PromiseSlides name={name} onDone={onDone} />;
}

function PromiseSlides({ name, onDone }: { name: string; onDone: () => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  const first = name.trim().split(/\s+/)[0] ?? "";
  const [i, setI] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const touch = useRef<number | null>(null);

  useEffect(() => { const d = dialog.current; d?.showModal(); return () => d?.close(); }, []);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [i]);

  // Honest comparison: ChatGPT can read files and write plans too. The difference is who does the work.
  const rows: [string, string][] = [
    [tr("يرتّب الأهم من امتحاناتك القديمة لوحده", "Ranks topics from your past papers by itself"), tr("لازم تعرف تسأله وتلزق كل حاجة", "You have to prompt it and paste everything")],
    [tr("خطة بالساعة بتتظبط مع ميعاد امتحانك", "Hour plan that follows your exam date"), tr("خطة مرة، وإنت اللي تفتكر تعدّلها", "A plan once; updating it is on you")],
    [tr("فاكر قفلت إيه وفاضلك إيه", "Tracks what you've closed and what's left"), tr("بيعرف اللي إنت تحكيهوله بس", "Knows only what you tell it")],
    [tr("بالمصري وبمصطلحات منهجك", "Egyptian Arabic, your syllabus' terms"), tr("لازم تطلب منه كده كل مرة", "Only if you ask every time")],
  ];

  const slides = [
    {
      key: "what",
      kicker: tr(first ? `أهلًا يا ${first} 👋` : "أهلًا بيك 👋", "Welcome 👋"),
      title: tr("توقّع بيعمل حاجة واحدة: يقولك تذاكر إيه بالظبط", "Tawaqqa tells you exactly what to study"),
      body: (
        <>
        {/* Files go in, the AI reads them, the plan comes out (plays a few times, then rests). */}
        <div className="wt-pipe pi-pipe" aria-hidden>
          <div className="wt-pipe-files"><span>📄 {tr("امتحانات", "Papers")}</span><span>📘 {tr("ملزمة", "Notes")}</span><span>🎙️ {tr("محاضرة", "Lecture")}</span></div>
          <div className="wt-pipe-arrow"><i /><i /><i /></div>
          <div className="wt-pipe-ai">🧠<small>{tr("توقّع", "AI")}</small></div>
          <div className="wt-pipe-arrow"><i /><i /><i /></div>
          <div className="wt-pipe-out"><span>🔥 {tr("الأهم", "Top")}</span><span>⏳ {tr("خطة", "Plan")}</span><span>🎯 {tr("أسئلة", "Quiz")}</span></div>
        </div>
        <ol className="wt-flow">
          {[["📤", tr("ترفع موادك وامتحاناتك القديمة", "Upload your material and past papers")], ["🔮", tr("نطلعلك الأهم والمتكرر بالترتيب", "We rank what matters and repeats")], ["⏳", tr("نعملك خطة بالساعة لحد يوم الامتحان", "We plan your hours to exam day")]].map(([icon, t], n) => (
            <li key={icon} style={{ ["--n" as string]: n }}><span aria-hidden>{icon}</span><b>{t}</b></li>
          ))}
        </ol>
        </>
      ),
    },
    {
      key: "how",
      kicker: tr("بيساعدك إزاي؟", "How it helps"),
      title: tr("بدل ما تذاكر كل حاجة… تذاكر الصح", "Study the right things, not everything"),
      body: (
        <ol className="wt-flow">
          {[["🧑‍🏫", tr("مدرّس يشرحلك أي نقطة من ملفك", "A tutor that explains from your file")], ["📝", tr("أسئلة وامتحانات تجريبية زي امتحانك", "Practice questions like your exam")], ["📈", tr("تشوف جاهزيتك بتزيد يوم بيوم", "Watch your readiness grow daily")]].map(([icon, t], n) => (
            <li key={icon} style={{ ["--n" as string]: n }}><span aria-hidden>{icon}</span><b>{t}</b></li>
          ))}
        </ol>
      ),
    },
    {
      key: "vs",
      kicker: tr("طب ما أستخدم ChatGPT؟", "Why not just ChatGPT?"),
      title: tr("ChatGPT شاطر… بس إنت اللي لازم تشغّله", "ChatGPT is smart, but you have to drive it"),
      body: (
        <table className="pi-vs">
          <thead><tr><th>{tr("توقّع بيعملها لوحده", "Tawaqqa does it for you")}</th><th>ChatGPT</th></tr></thead>
          <tbody>{rows.map(([a, b], n) => <tr key={a} style={{ ["--n" as string]: n }}><td className="ok">✓ {a}</td><td className="no">{b}</td></tr>)}</tbody>
        </table>
      ),
    },
    {
      key: "promise",
      kicker: tr("وعدنا ليك 🤝", "Our promise 🤝"),
      title: tr("في دقايق… خطتك لحد آخر امتحان", "In minutes: your plan to the last exam"),
      body: (
        <div className="pi-promise">
          <p>{tr("هتعرف من أول يوم إنت بتذاكر إيه وليه. مش هنضيّع وقتك.", "From day one you'll know what to study and why.")}</p>
          <p className="pi-price">{tr(`كل موادك للترم كله بـ${PLAN.egp} جنيه بس.`, `All subjects, whole term: ${PLAN.egp} EGP.`)}</p>
          <p className="pi-refund">🛡️ {tr("ولو اشتركت وما نفعكش… فلوسك ترجعلك كاملة خلال 7 أيام.", "Subscribe and it's not for you? Full refund within 7 days.")}</p>
        </div>
      ),
    },
  ];
  const s = slides[i];
  const last = i === slides.length - 1;
  const finish = () => onDone();
  const next = () => { if (last) finish(); else setI(i + 1); };
  const back = () => setI(Math.max(0, i - 1));

  return (
    <dialog
      ref={dialog}
      className="wt"
      aria-labelledby="pi-title"
      onCancel={(e) => { e.preventDefault(); if (last) finish(); }}
      onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        if (touch.current === null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        touch.current = null;
        if (Math.abs(dx) < 60) return;
        if ((dx < 0) === ar) next(); else back();
      }}
    >
      <div className="wt-top">
        <div className="wt-bar" role="progressbar" aria-valuemin={1} aria-valuemax={slides.length} aria-valuenow={i + 1} aria-label={tr("التقدّم", "Progress")}>
          <i style={{ width: `${((i + 1) / slides.length) * 100}%` }} />
        </div>
        <span className="wt-count">{i + 1}/{slides.length}</span>
      </div>
      <div className="wt-slide" key={s.key}>
        <span className="wt-kicker">{s.kicker}</span>
        <h1 id="pi-title" ref={heading} tabIndex={-1}>{s.title}</h1>
        {s.body}
      </div>
      <div className="wt-actions">
        {i > 0 && <button type="button" className="btn" onClick={back}>{tr("رجوع", "Back")}</button>}
        <button type="button" className="btn primary wt-next" onClick={next}>
          {last ? tr("📤 يلا، ارفع أول مادة", "📤 Upload my first subject") : tr("التالي ←", "Next →")}
        </button>
      </div>
    </dialog>
  );
}
