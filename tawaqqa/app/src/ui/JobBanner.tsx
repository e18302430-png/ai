import { useEffect, useState } from "react";
import { useT } from "./context";
import "./job-banner.css";

/**
 * A thin bar on every screen while an analysis runs elsewhere («⏳ بنحلل… ارجع للتحليل») and once it
 * finishes («🎉 جاهز — افتح»), so the student never has to upload again or refresh to find it.
 */
export function JobBanner({ running, done, onBack, onOpen, onDismiss }: {
  running: { subject: string; startedAt: number } | null;
  done: { subject: string } | null;
  onBack: () => void;
  onOpen: () => void;
  onDismiss: () => void;
}) {
  const { lang } = useT();
  const ar = lang === "ar";
  const [now, setNow] = useState(() => Date.now());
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
      <b>{ar ? `بنحلل «${running.subject}»…` : `Analysing “${running.subject}”…`}</b>
      <span className="jb-time" dir="ltr">{Math.floor(sec / 60)}:{String(sec % 60).padStart(2, "0")}</span>
      <button type="button" className="jb-go" onClick={onBack}>{ar ? "شوف التحليل" : "View"}</button>
    </div>
  );
}
