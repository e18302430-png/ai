import { JourneyRoad } from "../ui/JourneyRoad";
import { useEffect, useState } from "react";
import { useT } from "../ui/context";
import type { Launch } from "../App";
import { AnalysingScene, factsFromFiles } from "../ui/AnalysingScene";

export function Processing({ onCancel, launch, upload }: { onCancel: () => void; launch?: Launch; /** Files reaching storage: «📤 رفعنا 3 من 7». */ upload?: { done: number; total: number } | null }) {
  const { t, lang } = useT();
  const [step, setStep] = useState(0);
  const [sec, setSec] = useState(0);

  // Steps advance on a timer (the server works in passes and can't stream progress through one upload);
  // the last step stays "on" until the result arrives.
  useEffect(() => {
    const a = setInterval(() => setStep((s) => Math.min(s + 1, t.processing.length - 1)), 9000);
    const b = setInterval(() => setSec((s) => s + 1), 1000);
    return () => [a, b].forEach(clearInterval);
  }, [t.processing.length]);

  const ar = lang === "ar";
  const labels = stageLabels(launch, ar) ?? t.processing;
  const files = launch?.files ?? [];
  // One calm scene instead of ten things at once: the stage, the student's own files, and facts we know for sure.
  return (
    <main className="screen">
      <div className="process wait" aria-live="polite">
        <JourneyRoad at={1} />
        {launch?.batch && <span className="pl-kicker">{ar ? `المادة ${launch.batch.n} من ${launch.batch.total}: ${launch.batch.subject}` : `Subject ${launch.batch.n} of ${launch.batch.total}: ${launch.batch.subject}`}</span>}
        {upload && upload.done < upload.total && (
          <b className="pl-upload">📤 {ar ? `بنرفع ملفاتك: ${upload.done} من ${upload.total}` : `Uploading your files: ${upload.done} of ${upload.total}`} <small className="muted">{ar ? "(لو النت ضعيف بنعيد المحاولة لوحدنا)" : "(we retry on a weak connection)"}</small></b>
        )}
        <AnalysingScene ar={ar} p={{ stage: Math.min(step, labels.length - 1), stages: labels, files, facts: factsFromFiles(files, ar) }} />
        {sec > 60 && <p className="small" style={{ margin: 0 }}>{ar ? "لسه شغالين — بنراجع كل سؤال ومفتاح إجابته عشان التوقع يبقى مظبوط 💪" : "Still working — checking every question and answer key 💪"}</p>}
        <p className="muted small" style={{ maxWidth: 340, margin: "0 auto" }}>👌 {t.processing_note}</p>
        <button className="link-btn" onClick={() => { if (window.confirm(ar ? "نلغي التحليل؟ رصيدك هيرجعلك على طول." : "Cancel the analysis? Your credit comes back right away.")) onCancel(); }}>{ar ? "✕ إلغاء التحليل (ورصيدك يرجعلك)" : "✕ Cancel (credit refunded)"}</button>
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
