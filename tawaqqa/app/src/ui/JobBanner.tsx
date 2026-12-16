import { useEffect, useState } from "react";
import { useT } from "./context";
import { analysisProgress } from "../lib/api";
import { stageView } from "../lib/jobStage";
import "./job-banner.css";

/**
 * A thin bar on every screen while an analysis runs elsewhere («⏳ بنحلل… ارجع للتحليل») and once it
 * finishes («🎉 جاهز — افتح»), so the student never has to upload again or refresh to find it.
 */
export function JobBanner({ running, done, onBack, onOpen, onDismiss }: {
  running: { subject: string; startedAt: number; id?: string } | null;
  done: { subject: string } | null;
  onBack: () => void;
  onOpen: () => void;
  onDismiss: () => void;
}) {
  const { lang } = useT();
  const ar = lang === "ar";
  const [now, setNow] = useState(() => Date.now());
  const [stage, setStage] = useState<string | null>(null);
  const id = running?.id;
  // «⏳ مراحل التحليل الحقيقية»: the real step, not just a clock.
  useEffect(() => {
    setStage(null);
    if (!id) return;
    let alive = true;
    const ask = () => {
      if (document.visibilityState !== "visible") return; // locked phone → Telegram carries it; don't poll
      void analysisProgress(id).then((p) => {
        const v = stageView(p, ar);
        if (!alive || !v) return;
        if (v.ended) { clearInterval(t); return; } // job finished: stop polling a done job
        setStage(v.labels[v.index].replace(/…$/, "") + (v.detail ? ` (${v.detail})` : ""));
      });
    };
    ask();
    const t = setInterval(ask, 8000);
    const onVis = () => { if (document.visibilityState === "visible") ask(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { alive = false; clearInterval(t); document.removeEventListener("visibilitychange", onVis); };
  }, [id, ar]);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [running]);
  if (done) return (
    <div className="jb done" role="status">
      <span aria-hidden>🎉</span>
      <b>{ar ? `«${done.subject}» جاهز!` : `“${done.subject}” is ready!`}</b>
      <button type="button" className="jb-go" onClick={onOpen}>{ar ? "افتح ←" : "Open →"}</button>
      <button type="button" className="jb-x" aria-label={ar ? "اقفل" : "Close"} onClick={onDismiss}>×</button>
    </div>
  );
  if (!running) return null;
  const sec = Math.max(0, Math.floor((now - running.startedAt) / 1000));
  return (
    <div className="jb" role="status">
      <span className="jb-spin" aria-hidden />
      <b>{ar ? `بنحلل «${running.subject}»…` : `Analysing “${running.subject}”…`}{stage && <small className="jb-stage"> {stage}</small>}</b>
      <span className="jb-time" dir="ltr">{Math.floor(sec / 60)}:{String(sec % 60).padStart(2, "0")}</span>
      <button type="button" className="jb-go" onClick={onBack}>{ar ? "شوف التحليل" : "View"}</button>
    </div>
  );
}
