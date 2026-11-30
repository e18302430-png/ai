import { useEffect, useState } from "react";
import { useT } from "../ui/context";
import { IconLogo } from "../ui/icons";

/** Evidence-based study tips shown while the AI works — the wait teaches something. */
const TIPS_AR = [
  "🧠 إنك تختبر نفسك أقوى من إنك تعيد القراية مرتين — اسمها «Retrieval practice» وأثبتتها أبحاث جامعة واشنطن.",
  "📅 مراجعة الموضوع بعد يومين وبعد 5 أيام بتثبّته أكتر من 5 ساعات ورا بعض. خطتك هتعمل كده لوحدها.",
  "🔀 لخبط المواضيع وإنت بتحل (مسألة من باب، وبعدها من باب تاني) — مخك بيتعلم يختار القانون الصح.",
  "🎓 لو عرفت تشرح الدرس لأخوك الصغير يبقى فهمته. جرّب وضع «اشرحها إنت» في المدرّس.",
  "😴 النوم بعد المذاكرة بيثبّت المعلومة. سهر ليلة الامتحان بيضيّع اللي ذاكرته.",
  "⏱️ 25 دقيقة تركيز + 5 راحة (بومودورو) أحسن من 3 ساعات وإنت ماسك الموبايل.",
  "✍️ اكتب الحاجة اللي فاكرها من غير ما تبص في الكتاب، وبعدين قارن — دي أسرع طريقة تعرف ناقصك إيه.",
];
const TIPS_EN = [
  "🧠 Testing yourself beats re-reading twice — retrieval practice.",
  "📅 Reviewing after 2 and 5 days beats 5 hours in a row. Your plan does this for you.",
  "🔀 Mix topics while practising — your brain learns to pick the right method.",
  "🎓 If you can teach it to a younger sibling, you understand it. Try “You teach it” mode.",
  "😴 Sleep after studying locks memories in.",
  "⏱️ 25 focused minutes + 5 off beats 3 hours with your phone in hand.",
  "✍️ Write what you remember without looking, then compare — the fastest way to find gaps.",
];

export function Processing({ onCancel }: { onCancel: () => void }) {
  const { t, lang } = useT();
  const [step, setStep] = useState(0);
  const [sec, setSec] = useState(0);
  const tips = lang === "ar" ? TIPS_AR : TIPS_EN;
  const [tip, setTip] = useState(() => Math.floor(Math.random() * tips.length));

  // Steps advance on a timer (the server works in passes and can't stream progress through one upload);
  // the last step stays "on" until the result arrives.
  useEffect(() => {
    const a = setInterval(() => setStep((s) => Math.min(s + 1, t.processing.length - 1)), 9000);
    const b = setInterval(() => setSec((s) => s + 1), 1000);
    const c = setInterval(() => setTip((i) => (i + 1) % tips.length), 8000);
    return () => [a, b, c].forEach(clearInterval);
  }, [t.processing.length, tips.length]);

  const mm = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
  return (
    <main className="screen">
      <div className="process wait" aria-live="polite">
        <div className="wait-bot" aria-hidden>
          <span className="logo"><IconLogo /></span>
          <span className="wait-beam" />
          <span className="wait-page p1" /><span className="wait-page p2" /><span className="wait-page p3" />
        </div>
        <div className="wait-clock" dir="ltr">{mm}</div>
        <ul className="steps">
          {t.processing.map((label, i) => (
            <li key={label} className={i < step ? "done" : i === step ? "on" : ""}>
              <i /> {label}
            </li>
          ))}
        </ul>
        {sec > 60 && <p className="small" style={{ margin: 0 }}>{lang === "ar" ? "لسه شغالين — بنراجع كل سؤال ومفتاح إجابته عشان التوقع يبقى مظبوط 💪" : "Still working — checking every question and answer key 💪"}</p>}
        <div className="wait-tip" key={tip}>
          <b>{lang === "ar" ? "معلومة على ما نخلص" : "While you wait"}</b>
          <span>{tips[tip]}</span>
        </div>
        <p className="muted small" style={{ maxWidth: 320, margin: "0 auto" }}>{t.processing_note}</p>
        <button className="link-btn" onClick={onCancel}>{t.back}</button>
      </div>
    </main>
  );
}
