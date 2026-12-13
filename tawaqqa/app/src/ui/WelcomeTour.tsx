import { useEffect, useRef, useState } from "react";
import { useT } from "./context";
import { TelegramConnect } from "./TelegramConnect";
import { cloud } from "../lib/supabase";
import type { TgStatus } from "../lib/api";
import "./welcome-tour.css";

/**
 * The welcome tour — once per account, three slides, skippable (docs/experts/25: get to value fast):
 * hello + how it works · Telegram (live phone demo + the real link button, never blocking) · «ارفع موادك».
 * The Ready screen asks for Telegram again after the first analysis, when the student has seen the value.
 */
export function WelcomeTour({ name, goal, onDone }: { name: string; goal: number | null; onDone: () => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  const first = name.trim().split(/\s+/)[0] ?? "";
  const [i, setI] = useState(0);
  const [seen, setSeen] = useState(0);
  const [tg, setTg] = useState<TgStatus | null>(null);
  const [tgLater, setTgLater] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const touch = useRef<number | null>(null);

  useEffect(() => {
    const d = dialog.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [i]);

  // Telegram never blocks: linked, unavailable, or «later» all move on (docs/experts/25: value first).
  const tgOk = !cloud || !!tg?.linked || (tg !== null && !tg.configured) || tgLater;

  const slides = [
    {
      key: "hello",
      kicker: tr("أهلًا بيك 🎉", "Welcome 🎉"),
      title: first ? tr(`حسابك جاهز يا ${first}!`, `Your account is ready, ${first}!`) : tr("حسابك جاهز!", "Your account is ready!"),
      body: (
        <>
          <p className="wt-lead">{tr("توقّع مش موقع أسئلة — ده فريق مذاكرة كامل شغّال عشانك، ومبني على موادك إنت. ده بيشتغل كده في 4 خطوات:", "Tawaqqa is a whole study team built on your own material. Here's how it works:")}</p>
          <ol className="wt-flow">
            {[["📤", tr("ترفع مادة، محاضرة أو امتحانات قديمة", "Upload a subject, lecture or past papers")], ["🧠", tr("الذكاء الاصطناعي يعرف كل ملف لوحده ويحلله", "The AI recognises and analyses each file")], ["🔮", tr("نرتّبلك الدروس حسب تكرارها في الامتحانات اللي فاتت", "We rank what's likely to come")], ["🧑‍🏫", tr("نذاكر معاك خطوة بخطوة لحد يوم الامتحان", "We study with you to exam day")]].map(([icon, t], n) => (
              <li key={icon} style={{ ["--n" as string]: n }}><span aria-hidden>{icon}</span><b>{t}</b></li>
            ))}
          </ol>
          {goal ? <p className="wt-goal">🎯 {tr(`هدفك ${goal}% — وكل حاجة هتتبني عليه.`, `Your goal: ${goal}% — everything builds on it.`)}</p> : null}
        </>
      ),
    },
    {
      key: "telegram",
      kicker: tr("خطوة بتفرق جدًا ⭐ (اختيارية)", "A step that matters ⭐ (optional)"),
      title: tr("مدرّسك في جيبك على تيليجرام", "Your tutor in your pocket"),
      body: (
        <>
          <div className="wt-phone" aria-hidden>
            <div className="wt-phone-top"><span>🎓</span><b>{tr("توقّع", "Tawaqqa")}</b><small>bot</small></div>
            <div className="wt-chat">
              <p className="in" style={{ ["--d" as string]: 0 }}>☀️ {tr(`صباح الخير${first ? ` يا ${first}` : ""}! جاهزيتك 62% — النهارده 3 مواضيع بس.`, "Good morning! Readiness 62% — just 3 topics today.")}</p>
              <p className="btns" style={{ ["--d" as string]: 1 }}><span>📅 {tr("خطة النهارده", "Today's plan")}</span><span>🏆 {tr("تحدّي", "Challenge")}</span></p>
              <p className="out" style={{ ["--d" as string]: 2 }}>🏆 {tr("تحدّي 5 أسئلة", "5-question challenge")}</p>
              <div className="poll" style={{ ["--d" as string]: 3 }}>
                <b>(1/5) {tr("وحدة قياس شدة التيار؟", "Unit of current?")}</b>
                <span className="ok">✓ {tr("الأمبير", "Ampere")}</span><span>{tr("الفولت", "Volt")}</span><span>{tr("الأوم", "Ohm")}</span>
              </div>
              <p className="in" style={{ ["--d" as string]: 4 }}>🔥 {tr("برافو! 5 من 5 — جاهزيتك بقت 68%", "5/5 — readiness now 68%")}</p>
            </div>
          </div>
          <ol className="wt-steps">
            <li><b>{tr("دوس «افتح تيليجرام واربط»", "Tap «Open Telegram & link»")}</b> {tr("تحت.", "below.")}</li>
            <li><b>{tr("هيفتحلك بوت توقّع — دوس Start", "Tawaqqa's bot opens — tap Start")}</b> {tr("(أو «ابدأ»).", "")}</li>
            <li><b>{tr("ارجع هنا", "Come back here")}</b> {tr("— هتلاقي ✅ متربط لوحده، والقائمة تحت الشات.", "— it shows ✅ linked by itself.")}</li>
          </ol>
          {cloud && <TelegramConnect onStatus={setTg} />}
          {tg?.linked && <p className="wt-yay" role="status">🎉 {tr("عاش! تيليجرام اتربط — بكرة الصبح هتوصلك أول رسالة.", "Linked! Your first message arrives tomorrow morning.")}</p>}
          {!tgOk && (
            <button type="button" className="wt-later" onClick={() => { setTgLater(true); setI((n) => n + 1); setSeen((v) => Math.max(v, i + 1)); }}>
              {tr("مش دلوقتي — هربطه بعد أول تحليل", "Not now — I'll link it after my first analysis")}
            </button>
          )}
        </>
      ),
    },
    {
      key: "go",
      kicker: tr("جاهز 🚀", "Ready 🚀"),
      title: tr("يلا نبدأ بموادك", "Let's start with your material"),
      body: (
        <>
          <p className="wt-lead">{tr("ارفع مادة كاملة، محاضرة، صور كشكول، أو امتحانات قديمة — لمادة واحدة أو أكتر. في دقايق هتلاقي توقّعك وخطتك جاهزين.", "Upload a subject, a lecture, notebook photos or past papers — in minutes your prediction and plan are ready.")}</p>
          <div className="wt-files" aria-hidden><span>📚 {tr("مادة", "Subject")}</span><span>🎙️ {tr("محاضرة", "Lecture")}</span><span>🧾 {tr("امتحانات", "Exams")}</span><span>📸 {tr("صور", "Photos")}</span></div>
          <p className="wt-note">💡 {tr("تايه في أي وقت؟ 🏠 «الرئيسية» دايمًا بتقولك الخطوة الجاية، و«المزيد» فيها كل الأدوات والجولة دي تاني.", "Lost? Home always shows your next step; «More» has every tool and this tour.")}</p>
        </>
      ),
    },
  ];
  const s = slides[i];
  const last = i === slides.length - 1;
  const blocked = false;
  const goTo = (n: number) => { setI(n); setSeen((v) => Math.max(v, n)); };
  const next = () => { if (blocked) return; if (last) onDone(); else goTo(i + 1); };
  const back = () => setI(Math.max(0, i - 1));

  return (
    <dialog
      ref={dialog}
      className="wt"
      aria-labelledby="wt-title"
      // Escape = «تخطّي».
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
        {!last && <button type="button" className="wt-skip" onClick={onDone}>{tr("تخطّي", "Skip")}</button>}
        <div className="wt-bar" role="progressbar" aria-valuemin={1} aria-valuemax={slides.length} aria-valuenow={i + 1} aria-label={tr("التقدّم", "Progress")}>
          <i style={{ width: `${((i + 1) / slides.length) * 100}%` }} />
        </div>
        <span className="wt-count">{i + 1}/{slides.length}</span>
      </div>
      <div className="wt-dots" role="tablist" aria-label={tr("الشرائح", "Slides")}>
        {slides.map((x, n) => <button key={x.key} type="button" role="tab" aria-selected={n === i} aria-label={`${n + 1}`} disabled={n > seen} onClick={() => setI(n)} />)}
      </div>
      <div className="wt-slide" key={s.key}>
        <span className="wt-kicker">{s.kicker}</span>
        <h1 id="wt-title" ref={heading} tabIndex={-1}>{s.title}</h1>
        {s.body}
      </div>
      <div className="wt-actions">
        {i > 0 && <button type="button" className="btn" onClick={back}>{tr("رجوع", "Back")}</button>}
        <button type="button" className="btn primary wt-next" disabled={blocked} onClick={next}>
          {last ? tr("📤 ارفع موادك", "📤 Upload my material") : tr("التالي ←", "Next →")}
        </button>
      </div>
    </dialog>
  );
}
