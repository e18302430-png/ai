import { JourneyRoad } from "../ui/JourneyRoad";
import { useEffect, useState } from "react";
import { useT } from "../ui/context";
import type { Launch } from "../App";
import { AnalysingScene, factsFromFiles } from "../ui/AnalysingScene";
import { analysisProgress } from "../lib/api";
import { stageView, type ServerProgress } from "../lib/jobStage";

export function Processing({ onCancel, launch, upload, jobId }: { onCancel: () => void; launch?: Launch; /** Files reaching storage: «📤 رفعنا 3 من 7». */ upload?: { done: number; total: number } | null; /** «⏳ مراحل التحليل الحقيقية»: the request id the server tracks. */ jobId?: string }) {
  const { t, lang } = useT();
  const [step, setStep] = useState(0);
  const [sec, setSec] = useState(0);
  const [server, setServer] = useState<ServerProgress | null>(null);

  // The real stage, asked every 8 s once the upload is done (also after leaving and coming back).
  // Only while the tab is visible: a locked phone gets the result on Telegram, so polling then just
  // burns server CPU for nothing. We ping once more the moment the student comes back.
  useEffect(() => {
    if (!jobId || (upload && upload.done < upload.total)) return;
    let alive = true;
    const ask = () => {
      if (document.visibilityState !== "visible") return;
      void analysisProgress(jobId).then((p) => { if (alive && p?.stage) setServer(p); });
    };
    ask();
    const i = setInterval(ask, 8000);
    const onVis = () => { if (document.visibilityState === "visible") ask(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { alive = false; clearInterval(i); document.removeEventListener("visibilitychange", onVis); };
  }, [jobId, upload]);

  // Steps advance on a timer (the server works in passes and can't stream progress through one upload);
  // the last step stays "on" until the result arrives.
  useEffect(() => {
    const a = setInterval(() => setStep((s) => Math.min(s + 1, t.processing.length - 1)), 9000);
    const b = setInterval(() => setSec((s) => s + 1), 1000);
    return () => [a, b].forEach(clearInterval);
  }, [t.processing.length]);

  const ar = lang === "ar";
  const real = stageView(server, ar);
  const labels = real?.labels ?? stageLabels(launch, ar) ?? t.processing;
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
        <AnalysingScene ar={ar} p={real
          ? { stage: real.index, stages: labels, files, facts: factsFromFiles(files, ar), topics: real.topics, topicsNote: real.topicsNote, detail: real.detail }
          : { stage: Math.min(step, labels.length - 1), stages: labels, files, facts: factsFromFiles(files, ar) }} />
        {real?.ended === "queued" && <p className="small" style={{ margin: 0 }}>{ar ? "✅ ملفاتك اتحفظت ومكانك محجوز. في ضغط كبير على التحليل دلوقتي، فهنكمّل تحليلك لوحدنا أول ما يفضى ونبلّغك في الصفحة الرئيسية. رصيدك مش هيتخصم غير لما يخلص. تقدر تقفل الصفحة وتذاكر عادي." : "✅ Your files are saved and your place is kept. Analysis is very busy right now; we'll finish yours on our own and tell you on Home. No credit is used until it's done. You can close this page."}</p>}
        {sec > 60 && !real?.ended && <p className="small" style={{ margin: 0 }}>{ar ? "لسه شغالين — بنراجع كل سؤال ومفتاح إجابته عشان التوقع يبقى مظبوط 💪" : "Still working — checking every question and answer key 💪"}</p>}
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
