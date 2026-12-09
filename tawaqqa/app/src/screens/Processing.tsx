import { JourneyRoad } from "../ui/JourneyRoad";
import { useEffect, useState } from "react";
import { useT } from "../ui/context";
import { IconLogo } from "../ui/icons";
import type { Launch } from "../App";

const GOAL: Record<string, [string, string]> = {
  papers: ["حل امتحاناتي القديمة سؤال سؤال", "Solve my past papers"],
  map: ["أعرف هييجي إيه في الامتحان", "Know what will come up"],
  route: ["أوصل لدرجة معينة بأقل مجهود", "Reach a target score"],
  rescue: ["خطة طوارئ ساعة بساعة", "An hour-by-hour emergency plan"],
  exam: ["امتحان تجريبي بأسلوب الممتحن", "A mock exam"],
  plan: ["خطة مذاكرة يوم بيوم", "A day-by-day plan"],
  cards: ["بطاقات أراجع بيها", "Flashcards"],
  summary: ["ملخص ليلة الامتحان", "The exam-eve sheet"],
};
const KIND_ICON: Record<string, string> = { past_exam: "🧾", lecture: "🎓", notes: "📝" };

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

export function Processing({ onCancel, launch, upload }: { onCancel: () => void; launch?: Launch; /** Files reaching storage: «📤 رفعنا 3 من 7». */ upload?: { done: number; total: number } | null }) {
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
  const ar = lang === "ar";
  const labels = stageLabels(launch, ar) ?? t.processing;
  const stages = labels.length;
  // Honest progress: the stages advance on a timer (one upload can't stream progress); it never shows 100% before the result.
  const percent = Math.min(95, Math.round(((step + Math.min(1, (sec % 9) / 9)) / stages) * 100));
  return (
    <main className="screen">
      <div className="process wait" aria-live="polite">
        <JourneyRoad at={1} />
        <p className="pl-leave">👌 {ar ? "تقدر تسيب الصفحة دي وتروح أي مكان (حتى تربط تيليجرام) — هنكمّل في الخلفية، وشريط فوق هيوريك التقدّم ويبلّغك أول ما نخلص." : "You can leave this page — we keep working and a bar on top tells you when it's ready."}</p>
        {launch && (
          <section className="pl-head">
            <span className="pl-kicker">📍 {ar ? "إنت فين دلوقتي" : "Where you are now"}{launch.batch ? (ar ? ` · المادة ${launch.batch.n} من ${launch.batch.total}: ${launch.batch.subject}` : ` · subject ${launch.batch.n} of ${launch.batch.total}: ${launch.batch.subject}`) : ""}</span>
            {upload && upload.done < upload.total && (
              <b className="pl-upload">📤 {ar ? `بنرفع ملفاتك: ${upload.done} من ${upload.total}` : `Uploading your files: ${upload.done} of ${upload.total}`} <small className="muted">{ar ? "(لو النت ضعيف بنعيد المحاولة لوحدنا)" : "(we retry on a weak connection)"}</small></b>
            )}
            <b>{ar ? `المرحلة ${step + 1} من ${stages}: ${labels[step].replace(/…$/, "")}` : `Stage ${step + 1} of ${stages}: ${labels[step].replace(/…$/, "")}`}</b>
            <div className="pl-bar" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${percent}%` }} /></div>
            <span className="pl-goal">🎯 {ar ? "هدفك:" : "Your goal:"} {GOAL[launch.intent]?.[ar ? 0 : 1] ?? ""}</span>
            <ul className="pl-files">
              {launch.files.slice(0, 8).map((f, i) => <li key={i} style={{ ["--i" as string]: i }} data-read={i < Math.ceil(((step + 1) / stages) * launch.files.length) ? "yes" : "no"}><span aria-hidden>{KIND_ICON[f.kind] ?? "📄"}</span><span dir="auto">{f.name}</span></li>)}
              {launch.files.length > 8 && <li>+{launch.files.length - 8}</li>}
            </ul>
          </section>
        )}
        <div className="wait-bot" aria-hidden>
          <span className="logo"><IconLogo /></span>
          <span className="wait-beam" />
          <span className="wait-page p1" /><span className="wait-page p2" /><span className="wait-page p3" />
        </div>
        <div className="wait-clock" dir="ltr">{mm}</div>
        <ul className="steps">
          {labels.map((label, i) => (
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
        <button className="link-btn" onClick={() => { if (window.confirm(lang === "ar" ? "نلغي التحليل؟ رصيدك هيرجعلك على طول." : "Cancel the analysis? Your credit comes back right away.")) onCancel(); }}>{lang === "ar" ? "✕ إلغاء التحليل (ورصيدك يرجعلك)" : "✕ Cancel (credit refunded)"}</button>
      </div>
    </main>
  );
}

/** Stages that match what was uploaded: exams are analysed AND solved, lectures are read. */
function stageLabels(launch: Launch | undefined, ar: boolean): string[] | null {
  if (!launch) return null;
  const exams = launch.files.filter((f) => f.kind === "past_exam").length;
  const lectures = launch.files.filter((f) => f.kind === "lecture").length;
  return ar ? [
    "🔎 بنتعرّف على كل ملف: امتحان ولا محاضرة ولا مذكرة…",
    lectures ? `🎓 بنقرا ${lectures === 1 ? "المحاضرة" : `${lectures} محاضرات`} ونطلّع المواضيع…` : "📖 بنقرا المادة ونطلّع المواضيع…",
    exams ? `🧾 بنحلل ${exams === 1 ? "الامتحان" : `${exams} امتحانات`} ونحلّ كل سؤال فيها…` : "🧾 بندوّر على أي امتحانات في ملفاتك ونحلّها…",
    "🎯 بنكتشف نمط الممتحن ونحسب احتمال كل موضوع…",
    "📝 بنكتب امتحان تجريبي بأسلوبه…",
  ] : [
    "🔎 Recognising each file: exam, lecture or notes…",
    lectures ? `🎓 Reading ${lectures} lecture(s)…` : "📖 Reading the material…",
    exams ? `🧾 Analysing ${exams} past paper(s) and solving every question…` : "🧾 Looking for past papers in your files…",
    "🎯 Detecting the examiner's pattern…",
    "📝 Writing a mock in their style…",
  ];
}
