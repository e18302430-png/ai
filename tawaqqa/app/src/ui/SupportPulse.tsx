import { useEffect, useState } from "react";
import { myTickets, type Ticket } from "../lib/cloudData";
import { cloud } from "../lib/supabase";
import { headlineTicket, ticketStep, ticketThread, unreadForStudent } from "../lib/ticketThread";
import { useT } from "./context";
import { liveLine, TicketTracker } from "./TicketChat";

/**
 * Home, top: the student's open support request, impossible to miss — «💬 جالك رد من الدعم», «🔔 أكّد إن
 * مشكلتك اتحلت», or «🛠️ بنتابع مشكلتك» with the five-step road. Gone once they confirm it's solved.
 */
export function SupportPulse({ onOpen }: { onOpen: (ticket: string) => void }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [t, setT] = useState<Ticket | null>(null);
  useEffect(() => {
    if (!cloud) return;
    const load = () => myTickets().then((l) => setT(headlineTicket(l))).catch(() => {});
    load();
    const iv = setInterval(() => document.visibilityState === "visible" && load(), 45_000);
    return () => clearInterval(iv);
  }, []);
  if (!t) return null;
  const step = ticketStep(t);
  const unread = unreadForStudent(t);
  const lastAdmin = [...ticketThread(t)].reverse().find((m) => m.by === "admin");
  const title = step === 3 ? tr("🔔 أكّد إن مشكلتك اتحلت", "🔔 Confirm your problem is solved") : unread ? tr("💬 جالك رد من الدعم", "💬 Support replied") : tr("🛠️ بنتابع مشكلتك", "🛠️ We're on your problem");
  const cta = step === 3 ? tr("أكّد دلوقتي ←", "Confirm now →") : unread ? tr("افتح الرد ←", "Open the reply →") : tr("تابع الحالة ←", "Track it →");
  return (
    <button className={`tk-home s${step}`} onClick={() => onOpen(t.id)}>
      <span className="head">
        <b>{title}</b>
        {(unread || step === 3) && <span className="badge">{tr("جديد", "New")}</span>}
      </span>
      <TicketTracker t={t} compact />
      {unread && lastAdmin ? <span className="peek">«{lastAdmin.text}»</span> : <span className="small">{liveLine(t, lang).text}</span>}
      <span className="small" style={{ fontWeight: 700, color: "var(--brand)" }}>{cta}</span>
    </button>
  );
}
