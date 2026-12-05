import { useEffect, useRef, useState } from "react";
import { useT } from "./context";
import { TelegramConnect } from "./TelegramConnect";
import { cloud } from "../lib/supabase";
import type { TgStatus } from "../lib/api";
import "./welcome-tour.css";

/**
 * The welcome tour — required, once per account. Seven short slides: who we are, how Tawaqqa thinks,
 * the tools, a day with Tawaqqa, linking Telegram (a live phone demo + the real link button, and the
 * tour waits until it's linked or the student has watched the demo), a two-question check that the
 * student knows where things are, then «ارفع موادك».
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
  const [answers, setAnswers] = useState<(number | null)[]>([null, null]);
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
    ["🔮", tr("توقّع الامتحان", "Exam prediction"), tr("من امتحاناتك القديمة: إيه اللي هييجي وبأي أسلوب.", "What's likely to come, and how.")],
    ["🧑‍🏫", tr("مدرّس خاص 24 ساعة", "A 24/7 tutor"), tr("يشرحلك أي درس من موادك ويسألك لحد ما تفهم.", "Explains any lesson from your files.")],
    ["🧾", tr("امتحاناتك محلولة", "Solved past papers"), tr("كل سؤال قديم بحل نموذجي زي المصحّح.", "Every past question with a model answer.")],
    ["🛣️", tr("طريق النجاح", "Your route"), goal ? tr(`أقل مواضيع توصلك لـ ${goal}%.`, `Fewest topics to ${goal}%.`) : tr("أقل مواضيع توصلك لهدفك.", "Fewest topics to your goal.")],
    ["📝", tr("امتحانات تجريبية", "Mock exams"), tr("بنفس شكل امتحانك وتصحيح فوري.", "Shaped like your exam, marked instantly.")],
    ["🃏", tr("بطاقات ذكية", "Smart cards"), tr("بترجعلك اللي بتنساه في الوقت الصح.", "Bring back what you forget.")],
  ];
  const day: [string, string, string][] = [
    [tr("8 ص", "8 am"), "☀️", tr("رسالة تيليجرام: جاهزيتك وخطة يومك", "Telegram: readiness + today's plan")],
    [tr("4 م", "4 pm"), "🍅", tr("جلسة تركيز 25 دقيقة على أهم موضوع", "A 25-minute focus session")],
    [tr("6 م", "6 pm"), "🧑‍🏫", tr("المدرّس يشرحلك اللي وقفت فيه", "The tutor explains what stuck")],
    [tr("9 م", "9 pm"), "🏆", tr("تحدّي 5 أسئلة — وجاهزيتك تتحدّث", "5-question challenge, readiness updates")],
    [tr("11 م", "11 pm"), "🌙", tr("ورقة المراجعة قبل النوم", "Revision sheet before bed")],
  ];
  const quiz: { q: string; opts: string[]; right: number; why: string }[] = [
    {
      q: tr("عايز تعرف أكتر المواضيع اللي هتيجي في الامتحان وإنت على تيليجرام — تدوس على إيه؟", "On Telegram, which button shows the topics most likely to come up?"),
      opts: [tr("🃏 بطاقة مراجعة", "🃏 Flashcard"), tr("🔮 إيه اللي هييجي؟", "🔮 What will come up?"), tr("❓ مساعدة", "❓ Help")],
      right: 1,
      why: tr("بالظبط! وكمان «🏆 تحدّي 5 أسئلة» يقيس مستواك في دقيقتين.", "Exactly! And «🏆 Challenge» measures you in two minutes."),
    },
    {
      q: tr("إمتى التوقّع بيبقى أدق؟", "When is the prediction most accurate?"),
      opts: [tr("لما ترفع امتحانات قديمة أكتر", "When you upload more past papers"), tr("لما تفتح الموقع كتير", "When you open the site often"), tr("مالوش علاقة", "It makes no difference")],
      right: 0,
      why: tr("صح! كل امتحان قديم بيعلّمنا أسلوب الممتحن أكتر.", "Right — every past paper teaches us the examiner's style."),
    },
  ];
  const quizOk = answers.every((a, n) => a === quiz[n].right);
  // Telegram: done when linked, when it can't be linked from here, or once the student chose «later».
  const tgOk = !cloud || !!tg?.linked || (tg !== null && !tg.configured) || tgLater;

  const slides = [
    {
      key: "hello",
      kicker: tr("أهلًا بيك 🎉", "Welcome 🎉"),
      title: first ? tr(`حسابك جاهز يا ${first}!`, `Your account is ready, ${first}!`) : tr("حسابك جاهز!", "Your account is ready!"),
      body: (
        <>
          <p className="wt-lead">{tr("توقّع مش موقع أسئلة — ده فريق مذاكرة كامل شغّال عشانك، ومبني على موادك إنت. خد دقيقتين نعرّفك بيه عشان ماتتوهش أبدًا.", "Tawaqqa is a whole study team built on your own material. Two minutes so you never get lost.")}</p>
          <div className="wt-hero" aria-hidden>
            <span className="wt-orb">🎯</span>
            <b>{goal ? `${goal}%` : "✨"}</b>
            <small>{goal ? tr("هدفك — وكل حاجة هتتبني عليه", "your goal — everything builds on it") : tr("هدفك", "your goal")}</small>
          </div>
        </>
      ),
    },
    {
      key: "brain",
      kicker: tr("إزاي بيشتغل؟", "How it works"),
      title: tr("من ورقك لحد الامتحان", "From your papers to the exam"),
      body: (
        <>
          <div className="wt-pipe" aria-hidden>
            <div className="wt-pipe-files"><span>📄</span><span>📸</span><span>🧾</span></div>
            <div className="wt-pipe-arrow"><i /><i /><i /></div>
            <div className="wt-pipe-ai">🧠<small>AI</small></div>
            <div className="wt-pipe-arrow"><i /><i /><i /></div>
            <div className="wt-pipe-out"><span>🔮 87%</span><span>📅</span><span>📝</span></div>
          </div>
          <ol className="wt-flow">
            {[["📤", tr("ترفع مادة، محاضرة أو امتحانات قديمة", "Upload a subject, lecture or past papers")], ["🧠", tr("الذكاء الاصطناعي يعرف كل ملف لوحده ويحلله", "The AI recognises and analyses each file")], ["🔮", tr("نطلعلك إيه اللي هييجي بنسبة احتمال", "We rank what's likely to come")], ["🧑‍🏫", tr("نذاكر معاك خطوة بخطوة لحد يوم الامتحان", "We study with you to exam day")]].map(([icon, t], n) => (
              <li key={icon} style={{ ["--n" as string]: n }}><span aria-hidden>{icon}</span><b>{t}</b></li>
            ))}
          </ol>
        </>
      ),
    },
    {
      key: "powers",
      kicker: tr("هنساعدك بإيه؟", "How we help"),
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
      key: "day",
      kicker: tr("يومك مع توقّع", "A day with Tawaqqa"),
      title: tr("مش هتحتار تذاكر إيه تاني", "Never wonder what to study again"),
      body: (
        <ol className="wt-day">
          {day.map(([time, icon, t], n) => (
            <li key={time} style={{ ["--n" as string]: n }}><time>{time}</time><span aria-hidden>{icon}</span><b>{t}</b></li>
          ))}
        </ol>
      ),
    },
    {
      key: "telegram",
      kicker: tr("خطوة مهمة جدًا ⭐", "An important step ⭐"),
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
            <button type="button" className="wt-later" onClick={() => setTgLater(true)}>
              {tr("مش معايا تيليجرام دلوقتي — هربطه بعدين من ⚙️ الإعدادات", "No Telegram right now — I'll link it later in ⚙️ Settings")}
            </button>
          )}
        </>
      ),
    },
    {
      key: "check",
      kicker: tr("اتأكد إنك فاهم 🧠", "Quick check 🧠"),
      title: tr("سؤالين سريعين", "Two quick questions"),
      body: (
        <div className="wt-quiz">
          {quiz.map((x, n) => (
            <fieldset key={n}>
              <legend>{n + 1}. {x.q}</legend>
              {x.opts.map((o, k) => {
                const a = answers[n];
                const state = a === null ? "" : k === x.right && a === x.right ? "ok" : k === a ? "no" : "";
                return (
                  <button key={k} type="button" className={state} aria-pressed={a === k} disabled={a === x.right} onClick={() => setAnswers(answers.map((v, m) => (m === n ? k : v)))}>{o}</button>
                );
              })}
              {answers[n] !== null && <small role="status" className={answers[n] === x.right ? "ok" : "no"}>{answers[n] === x.right ? `✅ ${x.why}` : tr("❌ قريبة — جرّب تاني 😉", "❌ Close — try again 😉")}</small>}
            </fieldset>
          ))}
        </div>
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
          <p className="wt-note">💡 {tr("تايه في أي وقت؟ «جولة توقّع» موجودة في الرئيسية تحت «المزيد».", "Lost? Replay the tour from Home → More.")}</p>
        </>
      ),
    },
  ];
  const s = slides[i];
  const last = i === slides.length - 1;
  const blocked = (s.key === "telegram" && !tgOk) || (s.key === "check" && !quizOk);
  const goTo = (n: number) => { setI(n); setSeen((v) => Math.max(v, n)); };
  const next = () => { if (blocked) return; if (last) onDone(); else goTo(i + 1); };
  const back = () => setI(Math.max(0, i - 1));

  return (
    <dialog
      ref={dialog}
      className="wt"
      aria-labelledby="wt-title"
      // Required: Escape doesn't close it.
      onCancel={(e) => e.preventDefault()}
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
          {blocked ? (s.key === "telegram" ? tr("⬆️ اربط تيليجرام الأول", "⬆️ Link Telegram first") : tr("⬆️ جاوب صح الأول", "⬆️ Answer correctly first")) : last ? tr("📤 ارفع موادك", "📤 Upload my material") : tr("التالي ←", "Next →")}
        </button>
      </div>
    </dialog>
  );
}
