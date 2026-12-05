import { useEffect, useRef, useState } from "react";
import { useT } from "./context";
import { TelegramConnect } from "./TelegramConnect";
import { cloud } from "../lib/supabase";
import "./welcome-tour.css";

/**
 * Shown once, right after the account is created: what Tawaqqa does, how it helps, the full
 * workflow, and how to link Telegram. Ends on «ارفع موادك» — the gate the student goes to next.
 */
export function WelcomeTour({ name, goal, onDone }: { name: string; goal: number | null; onDone: () => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  const first = name.trim().split(/\s+/)[0] ?? "";
  const [i, setI] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const touch = useRef<number | null>(null);

  useEffect(() => {
    const d = dialog.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [i]);

  const powers: [string, string, string][] = [
    ["🔮", tr("توقّع الامتحان", "Exam prediction"), tr("من امتحاناتك القديمة: إيه اللي هييجي غالبًا وبأي أسلوب.", "From past papers: what's likely to come and how.")],
    ["🧑‍🏫", tr("مدرّس خاص 24 ساعة", "A 24/7 tutor"), tr("يشرحلك أي درس من موادك إنت، ويسألك لحد ما تفهم.", "Explains any lesson from your own material and checks you got it.")],
    ["🛣️", tr("طريق النجاح", "Your route"), goal ? tr(`خطة يوم بيوم توصلك لـ ${goal}% بأقل مجهود.`, `A day-by-day plan to reach ${goal}%.`) : tr("خطة يوم بيوم توصلك لهدفك.", "A day-by-day plan to your goal.")],
    ["📝", tr("امتحانات تجريبية", "Mock exams"), tr("بنفس شكل امتحانك، وتصحيح فوري بالشرح.", "Shaped like your real exam, marked instantly.")],
    ["🃏", tr("بطاقات مراجعة ذكية", "Smart flashcards"), tr("بترجعلك اللي بتنساه في الوقت الصح.", "Bring back what you forget, right on time.")],
    ["🌙", tr("ورقة ليلة الامتحان", "Night-before sheet"), tr("أهم حاجة في المادة كلها في صفحة.", "The whole subject's essentials on one page.")],
  ];
  const flow: [string, string][] = [
    ["📤", tr("ترفع موادك", "Upload")],
    ["🧠", tr("نحللها", "We analyse")],
    ["🔮", tr("نتوقع الامتحان", "Predict")],
    ["🧑‍🏫", tr("نذاكر معاك", "Study together")],
    ["📈", tr("نقيس جاهزيتك", "Measure readiness")],
  ];

  const slides = [
    {
      key: "hello",
      kicker: tr("أهلًا بيك 🎉", "Welcome 🎉"),
      title: first ? tr(`حسابك جاهز يا ${first}!`, `Your account is ready, ${first}!`) : tr("حسابك جاهز!", "Your account is ready!"),
      body: (
        <>
          <p className="wt-lead">{tr("توقّع مش مجرد موقع أسئلة — ده فريق مذاكرة كامل شغّال عشانك إنت، ومبني على موادك إنت.", "Tawaqqa isn't a question bank — it's a whole study team working for you, built on your own material.")}</p>
          <div className="wt-hero" aria-hidden>
            <span className="wt-orb">🎯</span>
            <b>{goal ? `${goal}%` : "✨"}</b>
            <small>{goal ? tr("هدفك — وكل حاجة هتتبني عليه", "your goal — everything builds on it") : tr("هدفك", "your goal")}</small>
          </div>
        </>
      ),
    },
    {
      key: "powers",
      kicker: tr("هنساعدك إزاي؟", "How we help"),
      title: tr("6 أدوات في مكان واحد", "Six tools in one place"),
      body: (
        <ul className="wt-powers">
          {powers.map(([icon, t, d], n) => (
            <li key={t} style={{ ["--n" as string]: n }}><span aria-hidden>{icon}</span><div><b>{t}</b><small>{d}</small></div></li>
          ))}
        </ul>
      ),
    },
    {
      key: "flow",
      kicker: tr("إزاي بيشتغل؟", "How it works"),
      title: tr("من الورق لحد الامتحان", "From your papers to the exam"),
      body: (
        <>
          <ol className="wt-flow">
            {flow.map(([icon, t], n) => <li key={t} style={{ ["--n" as string]: n }}><span aria-hidden>{icon}</span><b>{t}</b></li>)}
          </ol>
          <p className="wt-note">{tr("ارفع مادة واحدة، أو امتحان قديم واحد، أو كذا امتحان مع بعض — وكل ما ترفع أكتر، التوقّع يبقى أدق.", "Upload one subject, one past paper, or several — the more you add, the sharper the prediction.")}</p>
        </>
      ),
    },
    {
      key: "telegram",
      kicker: tr("مساعدك في جيبك", "Your assistant, in your pocket"),
      title: tr("اربط تيليجرام — مجانًا", "Link Telegram — free"),
      body: (
        <>
          <ul className="wt-tg">
            <li>☀️ {tr("كل صباح: خطة اليوم ونسبة جاهزيتك.", "Every morning: today's plan and readiness.")}</li>
            <li>📝 {tr("اختبار سريع بزرار واحد، والتصحيح فوري.", "One-tap quizzes, instant marking.")}</li>
            <li>💬 {tr("اسأل في أي درس واتشرحلك من موادك.", "Ask about any lesson, answered from your material.")}</li>
          </ul>
          <ol className="wt-steps">
            <li>{tr("دوس «اربط تيليجرام» (هنا أو من ⚙️ الإعدادات).", "Tap «Link Telegram» (here or in ⚙️ Settings).")}</li>
            <li>{tr("هيفتحلك بوت توقّع — دوس Start.", "Tawaqqa's bot opens — tap Start.")}</li>
            <li>{tr("خلاص! هتلاقي القائمة تحت الشات.", "Done — the menu appears under the chat.")}</li>
          </ol>
          {cloud && <TelegramConnect />}
          <p className="wt-note">{tr("تقدر تربطه بعدين من ⚙️ الإعدادات.", "You can link it later from ⚙️ Settings.")}</p>
        </>
      ),
    },
    {
      key: "go",
      kicker: tr("آخر خطوة", "Last step"),
      title: tr("يلا نبدأ بموادك 🚀", "Let's start with your material 🚀"),
      body: (
        <>
          <p className="wt-lead">{tr("ارفع ملخص، كتاب، صور كشكول، أو امتحانات قديمة. في دقايق هتلاقي توقّعك وخطتك جاهزين.", "Upload a summary, a book, notebook photos or past papers. In minutes your prediction and plan are ready.")}</p>
          <div className="wt-files" aria-hidden><span>📄 PDF</span><span>📸 {tr("صور", "Photos")}</span><span>📚 {tr("كتاب", "Book")}</span><span>🗂️ {tr("امتحانات", "Exams")}</span></div>
        </>
      ),
    },
  ];
  const s = slides[i];
  const last = i === slides.length - 1;
  const next = () => (last ? onDone() : setI(i + 1));
  const back = () => setI(Math.max(0, i - 1));

  return (
    <dialog
      ref={dialog}
      className="wt"
      aria-labelledby="wt-title"
      onCancel={(e) => { e.preventDefault(); onDone(); }}
      onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        if (touch.current === null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        touch.current = null;
        if (Math.abs(dx) < 60) return;
        // RTL: swiping left goes forward in Arabic.
        if ((dx < 0) === ar) next(); else back();
      }}
    >
      <div className="wt-top">
        <div className="wt-dots" role="tablist" aria-label={tr("الشرائح", "Slides")}>
          {slides.map((x, n) => <button key={x.key} type="button" role="tab" aria-selected={n === i} aria-label={`${n + 1}`} onClick={() => setI(n)} />)}
        </div>
        {!last && <button type="button" className="wt-skip" onClick={onDone}>{tr("تخطّي", "Skip")}</button>}
      </div>
      <div className="wt-slide" key={s.key}>
        <span className="wt-kicker">{s.kicker}</span>
        <h1 id="wt-title" ref={heading} tabIndex={-1}>{s.title}</h1>
        {s.body}
      </div>
      <div className="wt-actions">
        {i > 0 && <button type="button" className="btn" onClick={back}>{tr("رجوع", "Back")}</button>}
        <button type="button" className="btn primary wt-next" onClick={next}>{last ? tr("📤 ارفع موادك", "📤 Upload my material") : tr("التالي ←", "Next →")}</button>
      </div>
    </dialog>
  );
}
