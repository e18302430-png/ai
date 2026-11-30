import { useEffect, useRef, useState } from "react";
import { UNIVERSITIES } from "../lib/catalog";

/** Adds `.in` to every `.lp-reveal` element the first time it scrolls into view. */
export function useReveal() {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>(".lp-reveal"));
    if (!("IntersectionObserver" in window)) {
      els.forEach((e) => e.classList.add("in"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("in");
          io.unobserve(e.target);
        }
      }),
      { threshold: 0.18, rootMargin: "0px 0px -40px 0px" },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
}

/** True once the element is on screen (one-shot). */
function useInView<T extends HTMLElement>(threshold = 0.35) {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    if (!("IntersectionObserver" in window)) return setSeen(true);
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setSeen(true), io.disconnect()), { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [seen, threshold]);
  return [ref, seen] as const;
}

/** Mouse-follow glow on the hero (sets --mx / --my). */
export function useSpotlight<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(pointer: coarse)").matches) return;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - r.left}px`);
      el.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    el.addEventListener("pointermove", move);
    return () => el.removeEventListener("pointermove", move);
  }, []);
  return ref;
}

/** Endless strip of every university — "your university is here". */
export function UniMarquee({ ar }: { ar: boolean }) {
  const names = UNIVERSITIES.map((u) => (ar ? u.ar : u.en));
  const half = Math.ceil(names.length / 2);
  const rows = [names.slice(0, half), names.slice(half)];
  return (
    <div className="lp-marquee" aria-label={ar ? "الجامعات المدعومة" : "Supported universities"}>
      {rows.map((r, i) => (
        <div key={i} className={`lp-mq-row ${i ? "rev" : ""}`} aria-hidden={i > 0}>
          <div className="lp-mq-track">
            {[...r, ...r].map((n, j) => <span key={j} className="lp-mq-item">🎓 {n}</span>)}
          </div>
        </div>
      ))}
    </div>
  );
}

/* Deterministic "random" so the chaos looks the same on every render. */
const rnd = (i: number, s: number) => {
  const x = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** The syllabus pile explodes, then snaps into a ranked stack: the few pages that matter rise to the top. */
export function ChaosToOrder({ ar }: { ar: boolean }) {
  const tr = (a: string, e: string) => (ar ? a : e);
  const [ref, seen] = useInView<HTMLDivElement>(0.7); // on the pile itself: play only once it's really on screen
  const [ordered, setOrdered] = useState(false);
  useEffect(() => {
    if (!seen) return;
    const id = setTimeout(() => setOrdered(true), 1100);
    return () => clearTimeout(id);
  }, [seen]);
  const N = 18;
  const hot = new Set([2, 7, 11, 15]);
  const labels = [tr("الباب الأول", "Unit 1"), tr("القوانين", "Laws"), tr("المسائل", "Problems"), tr("التعريفات", "Definitions"), tr("المقال", "Essays"), tr("الرسومات", "Diagrams")];
  // ranked order: hot pages first
  const rank = [...Array(N).keys()].sort((a, b) => Number(hot.has(b)) - Number(hot.has(a)) || a - b);
  return (
    <section className="lp-section lp-chaos">
      <div className="lp-wrap lp-chaos-grid">
        <div className="lp-chaos-copy lp-reveal">
          <span className="lp-eyebrow">{tr("السر اللي المدرس الشاطر عارفه", "What great teachers already know")}</span>
          <h2 className="lp-h2">{ordered ? tr("مش كل المنهج بيتسأل بنفس القدر.", "Not every page gets asked equally.") : tr("المنهج كله قدامك.. وكله شكله مهم.", "The whole syllabus… and it all looks important.")}</h2>
          <p className="lp-sub">{tr("جزء صغير من المنهج بيتكرر في أغلب الأسئلة كل سنة. توقّع بيدوّر عليه في امتحانات مدرسك أو دكتورك أنت — ويطلّعهولك فوق، وتكمّل الباقي بالترتيب.", "A small part of the syllabus shows up in most questions year after year. Tawaqqa finds it in your own teacher's past exams, puts it on top — then you cover the rest in order.")}</p>
          <div className={`lp-chaos-meter ${ordered ? "on" : ""}`}>
            <span>{tr("وقت المذاكرة على الأهم", "Study time on what matters")}</span>
            <i><b /></i>
          </div>
        </div>
        <div ref={ref} className={`lp-pile ${seen ? "seen" : ""} ${ordered ? "ordered" : ""}`} aria-hidden>
          {[...Array(N).keys()].map((i) => {
            const pos = rank.indexOf(i);
            const isHot = hot.has(i);
            return (
              <span
                key={i}
                className={`lp-page ${isHot ? "hot" : ""}`}
                style={{
                  ["--cx" as string]: `${Math.round(rnd(i, 1) * 200 - 100)}px`,
                  ["--cy" as string]: `${Math.round(rnd(i, 2) * 240 - 120)}px`,
                  ["--cr" as string]: `${Math.round(rnd(i, 3) * 70 - 35)}deg`,
                  ["--oy" as string]: `${isHot ? pos * 46 : 4 * 46 + 14 + (pos - 4) * 9}px`,
                  ["--d" as string]: `${pos * 35}ms`,
                }}
              >
                {isHot ? <><b>{labels[pos % labels.length]}</b><em dir="ltr">{[91, 84, 77, 69][pos]}%</em></> : <i />}
              </span>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/** Interactive: drag the days-left slider and watch the plan rebuild itself. */
export function PlanBuilder({ ar }: { ar: boolean }) {
  const tr = (a: string, e: string) => (ar ? a : e);
  const [days, setDays] = useState(21);
  const top = Math.max(1, Math.round(days * 0.4));
  const review = Math.max(1, Math.round(days * 0.15));
  const rest = Math.max(0, days - top - review);
  const cells = [...Array(days).keys()].map((d) => (d < top ? "hot" : d < top + rest ? "rest" : "rev"));
  return (
    <section className="lp-section lp-alt">
      <div className="lp-wrap lp-reveal">
        <h2 className="lp-h2">{tr("فاضل كام يوم على امتحانك؟", "How many days until your exam?")}</h2>
        <p className="lp-sub">{tr("حرّك المؤشر — الخطة بتتبني من جديد قدامك.", "Drag the slider — the plan rebuilds in front of you.")}</p>
        <div className="lp-plan-builder">
          <label className="lp-days">
            <b dir="ltr">{days}</b> <span>{tr("يوم", "days")}</span>
            <input type="range" min={3} max={60} value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label={tr("الأيام الباقية", "Days left")} />
          </label>
          <div className="lp-cal">
            {cells.map((c, i) => <span key={`${days}-${i}`} className={`lp-day ${c}`} style={{ ["--d" as string]: `${i * 14}ms` }} />)}
          </div>
          <ul className="lp-legend">
            <li><i className="hot" /> {tr(`${top} يوم: الأهم الأول`, `${top} days: what matters most`)}</li>
            <li><i className="rest" /> {tr(`${rest} يوم: باقي المنهج بالترتيب`, `${rest} days: the rest, in order`)}</li>
            <li><i className="rev" /> {tr(`${review} يوم: مراجعة وامتحانات تجريبية`, `${review} days: revision & mock exams`)}</li>
          </ul>
          <p className="lp-foot">{days <= 7 ? tr("وقت ضيق؟ عادي — هتبدأ بالمواضيع اللي احتمالها أعلى ومش هتضيّع ساعة.", "Tight? Fine — you start with the most likely topics and waste no hour.") : tr("كل يوم فيه موضوع جديد + مراجعة متباعدة للي فات عشان ما يتنسيش.", "Every day: a new topic + spaced review of past ones so nothing fades.")}</p>
        </div>
      </div>
    </section>
  );
}

/**
 * «ليه مش ChatGPT؟» — same files, two different jobs. Contrasts WHO does the work (method + evidence),
 * never claims the chatbot answers worse. Both sides are labelled as illustrative.
 */
export function VsChatGPT({ ar, onStart }: { ar: boolean; onStart: () => void }) {
  const tr = (a: string, e: string) => (ar ? a : e);
  const [ref, seen] = useInView<HTMLElement>(0.35);
  const [step, setStep] = useState(0); // 0 idle → 1 files drop → 2 grid fills → 3 counted → 4 ranked
  const [run, setRun] = useState(0);
  useEffect(() => {
    if (!seen) return;
    setStep(1);
    const t = [setTimeout(() => setStep(2), 1300), setTimeout(() => setStep(3), 4600), setTimeout(() => setStep(4), 6200)];
    return () => t.forEach(clearTimeout);
  }, [seen, run]);
  const years = ["2021", "2022", "2023", "2024", "2025"];
  const topics: [string, string, number[]][] = [
    [tr("التعريفات", "Definitions"), "d", [0, 0, 1, 0, 0]],
    [tr("مسائل الباب التالت", "Unit 3 problems"), "a", [1, 1, 1, 1, 1]],
    [tr("الرسومات البيانية", "Graphs"), "c", [0, 1, 0, 1, 0]],
    [tr("المقال — الباب الأول", "Unit 1 essay"), "b", [1, 1, 0, 1, 1]],
  ];
  const counted = topics.map(([n, id, hits]) => ({ n, id, hits, c: hits.reduce((a, b) => a + b, 0) }));
  const order = [...counted].sort((a, b) => b.c - a.c).map((t) => t.id);
  const rows: [string, string][] = [
    [tr("بيلخّص الملزمة.", "Summarises the handout."), tr("بيعدّ كل موضوع اتسأل كام مرة في امتحانات مدرسك أنت، وبنفس الطريقة كل مرة.", "Counts how often each topic was asked in YOUR teacher's exams — the same way every time.")],
    [tr("كل مرة بتبدأ من الصفر.", "Starts from zero every time."), tr("امتحانات مادتك بتتحفظ في مكتبة المادة لدفعتك كلها، وتحليلك محفوظ لحد يوم الامتحان.", "Your subject's past papers are kept in a shared course library; your analysis stays until exam day.")],
    [tr("ميعرفش امتحانك إمتى.", "Doesn't know when your exam is."), tr("خطة يوم بيوم لحد الامتحان، بتبدأ بالأهم، وبتفكّرك على الإيميل.", "A day-by-day plan to exam day, most important first, with email reminders.")],
    [tr("أسئلة عامة.", "Generic questions."), tr("امتحان بأسلوب ممتحنك، وبابل شيت بالوقت زي اللجنة.", "A mock in your examiner's style, with a timed bubble sheet.")],
  ];
  return (
    <section className="lp-section lp-vs" id="vs" ref={ref}>
      <div className="lp-wrap">
        <span className="lp-eyebrow">{tr("السؤال اللي كل الناس بتسأله", "The question everyone asks")}</span>
        <h2 className="lp-h2">{tr("ChatGPT بيعرف كل حاجة.", "ChatGPT knows everything.")} <span className="mark">{tr("توقّع بيعرف ممتحنك.", "Tawaqqa knows your examiner.")}</span></h2>
        <p className="lp-sub">{tr("الشات بيرد على اللي تسأله. توقّع بيقولك تسأل عن إيه أصلًا.", "A chatbot answers what you ask. Tawaqqa tells you what to ask about in the first place.")}</p>

        <div className={`vs-stage s${step}`} aria-hidden>
          <div className="vs-files">{years.map((y, i) => <span key={y} style={{ ["--i" as string]: i }}>📄 {tr("امتحان", "Exam")} {y}</span>)}</div>
          <div className="vs-cards">
            <div className="vs-card chat">
              <b className="vs-title">💬 {tr("شات عادي", "A regular chat")}</b>
              <div className="vs-prompt"><span className="vs-caret" />{tr("اكتب سؤالك…", "Type your question…")}</div>
              <p className="vs-hint">{tr("لازم تعرف تسأل عن إيه، وتعيد رفع الملفات والشرح كل مرة.", "You have to know what to ask — and re-upload and re-explain every time.")}</p>
              <span className="vs-tag">{tr("مثال توضيحي", "Illustrative")}</span>
            </div>
            <div className="vs-card us">
              <b className="vs-title"><span className="vs-dot" /> {tr("توقّع", "Tawaqqa")}</b>
              <div className="vs-grid">
                <span />{years.map((y) => <em key={y} dir="ltr">{y.slice(2)}</em>)}<span />
              </div>
              <div className="vs-rows" style={{ height: counted.length * 38 }}>
                {counted.map((t) => (
                  <div key={t.id} className={`vs-row ${order[0] === t.id ? "top" : ""}`} style={{ transform: `translateY(${(step >= 4 ? order.indexOf(t.id) : counted.indexOf(t)) * 38}px)` }}>
                    <span className="vs-name">{t.n}</span>
                    {t.hits.map((h, i) => <i key={i} className={h ? "hit" : ""} style={{ ["--d" as string]: `${(counted.indexOf(t) * 5 + i) * 110}ms` }} />)}
                    <b className="vs-count">{tr(`${t.c} من 5`, `${t.c} of 5`)}</b>
                  </div>
                ))}
              </div>
              <p className="vs-cap">{tr("الترتيب من عدّ أسئلة ورقك، مش من إحساس.", "The ranking comes from counting your papers — not a hunch.")}</p>
              <span className="vs-tag">{tr("مثال توضيحي", "Illustrative")}</span>
            </div>
          </div>
        </div>

        <div className="vs-table lp-reveal">
          <div className="vs-th"><span>{tr("شات عادي", "Regular chat")}</span><span>{tr("توقّع", "Tawaqqa")}</span></div>
          {rows.map(([a, b]) => <div key={a} className="vs-tr"><span>{a}</span><span><b>✓</b> {b}</span></div>)}
        </div>
        <div className="row wrap" style={{ gap: 10, marginTop: 18, justifyContent: "center" }}>
          <button className="btn primary lp-cta" onClick={onStart}>{tr("جرّبها على امتحانات مدرسك", "Try it on your teacher's exams")}</button>
          <button className="link-btn lp-link" onClick={() => { setStep(0); setRun((r) => r + 1); }}>{tr("↺ شغّل المقارنة تاني", "↺ Replay")}</button>
        </div>
        <p className="lp-honest small">{tr("ChatGPT أداة ممتازة للشرح، واستخدمه لو حابب. توقّع معمول لحاجة واحدة: امتحانك.", "ChatGPT is a great explainer — use it if you like. Tawaqqa is built for one thing: your exam.")}</p>
      </div>
    </section>
  );
}
