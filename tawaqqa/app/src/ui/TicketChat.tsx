import type { Ticket } from "../lib/cloudData";
import { ticketStep, ticketThread } from "../lib/ticketThread";
import { useT } from "./context";

const when = (iso: string, lang: string) => new Date(iso).toLocaleString(lang === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** Where the support request is now: sent → the team saw it → answered → closed. */
export function TicketTracker({ t }: { t: Ticket }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const step = ticketStep(t);
  const again = step === 1 && ticketThread(t).some((m) => m.by === "admin");
  const steps = [
    tr("اتبعتت", "Sent"),
    again ? tr("مستنية رد الفريق", "Waiting for the team") : tr("فريق الدعم شافها", "Seen by the team"),
    tr("اتردّ عليك", "Answered"),
    tr("اتقفلت", "Closed"),
  ];
  return (
    <ol className="tk-track" aria-label={tr("حالة الطلب", "Request status")}>
      {steps.map((s, i) => (
        <li key={i} className={i < step ? "done" : i === step ? "now" : ""}>
          <span className="dot">{i < step || (i === step && step > 0) ? "✓" : i + 1}</span>
          <span className="lbl">{s}</span>
        </li>
      ))}
    </ol>
  );
}

/** The ticket as chat bubbles. `side` = whose messages sit on the reader's side. */
export function TicketChat({ t, side }: { t: Ticket; side: "student" | "admin" }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const name = { student: side === "student" ? tr("إنت", "You") : tr("الطالب", "Student"), admin: tr("فريق توقّع", "Tawaqqa team"), bot: tr("🤖 رد سريع آلي", "🤖 Instant auto-reply") };
  return (
    <div className="tk-chat">
      {ticketThread(t).map((m, i) => (
        <div key={i} className={`tk-msg ${m.by} ${m.by === side || (side === "admin" && m.by === "bot") ? "mine" : ""}`}>
          <span className="who">{name[m.by]}</span>
          <span className="txt">{m.text}</span>
          <span className="at">{when(m.at, lang)}</span>
        </div>
      ))}
    </div>
  );
}
