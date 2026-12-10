import { useEffect, useState } from "react";
import { SUPPORT_WHATSAPP, waLink } from "../lib/config";
import { supportMessage } from "../lib/api";
import { createTicket, myTickets, type Ticket } from "../lib/cloudData";
import { cloud } from "../lib/supabase";
import { Mascot } from "../ui/art";
import { useT } from "../ui/context";
import { TicketChat, TicketTracker } from "../ui/TicketChat";

const CATS = ["bug", "payment", "analysis", "suggestion", "other"] as const;

export function Support({ whatsapp }: { whatsapp: string | null }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const catLabel: Record<string, string> = {
    bug: tr("مشكلة في المنصة", "Platform problem"),
    payment: tr("الدفع والاشتراك", "Payment & subscription"),
    analysis: tr("نتيجة تحليل", "An analysis result"),
    content_report: tr("بلاغ عن محتوى", "Content report"),
    suggestion: tr("اقتراح", "Suggestion"),
    other: tr("حاجة تانية", "Other"),
  };
  const [cat, setCat] = useState<(typeof CATS)[number]>("bug");
  const [message, setMessage] = useState("");
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");

  const refresh = () => cloud && myTickets().then(setTickets).catch(() => {});
  useEffect(() => {
    refresh();
    // The team's reply shows up here by itself while the page is open.
    const iv = setInterval(() => document.visibilityState === "visible" && refresh(), 20_000);
    return () => clearInterval(iv);
  }, []);

  async function send() {
    setState("sending");
    try {
      await createTicket(cat, message.trim(), { page: location.pathname, ua: navigator.userAgent.slice(0, 160), lang });
      setMessage("");
      setState("sent");
      refresh();
    } catch {
      setState("error");
    }
  }

  const waText = tr(`أهلًا فريق توقّع 👋 عندي استفسار.${whatsapp ? ` (رقمي المسجّل: ${whatsapp})` : ""}`, `Hi Tawaqqa team 👋 I have a question.${whatsapp ? ` (my number: ${whatsapp})` : ""}`);

  return (
    <main className="screen stack-lg">
      <h2 style={{ fontSize: 24 }}>{tr("الدعم الفني", "Support")}</h2>

      <section className="card tip" style={{ cursor: "default" }}>
        <Mascot />
        <span className="stack" style={{ gap: 8 }}>
          <b>{tr("محتاج مساعدة؟ إحنا هنا", "Need help? We're here")}</b>
          <span className="muted small">{tr("أسرع طريقة: كلّمنا واتساب. أو ابعت تذكرة وهنرد عليك هنا.", "Fastest: WhatsApp us. Or open a ticket and we'll reply here.")}</span>
          {SUPPORT_WHATSAPP && (
            <a className="btn wa-btn" href={waLink(SUPPORT_WHATSAPP, waText)} target="_blank" rel="noreferrer">
              {tr("كلّمنا واتساب", "Chat on WhatsApp")}
            </a>
          )}
        </span>
      </section>

      {cloud ? (
        <>
          <section className="card stack">
            <h3>{tr("ابعت تذكرة", "Open a ticket")}</h3>
            <div className="row wrap" style={{ gap: 8 }}>
              {CATS.map((c) => (
                <button key={c} className={cat === c ? "pill brand" : "pill"} style={{ border: 0, cursor: "pointer" }} onClick={() => setCat(c)}>{catLabel[c]}</button>
              ))}
            </div>
            <textarea className="input" maxLength={4000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={tr("اكتب المشكلة بالتفصيل… (إيه اللي حصل، وفي أنهي صفحة)", "Describe the problem… (what happened, on which page)")} />
            {state === "sent" && <div className="banner" role="status">{tr("وصلتنا ✅ تابع حالة طلبك والرد تحت، وهيوصلك كمان على الإيميل.", "Received ✅ Follow its status and the reply below; you'll also get an email.")}</div>}
            {state === "error" && <div className="error">{tr("ما اتبعتتش. جرّب تاني أو كلّمنا واتساب.", "Not sent. Try again or use WhatsApp.")}</div>}
            <button className="btn primary" disabled={message.trim().length < 5 || state === "sending"} onClick={send}>{tr("ابعت", "Send")}</button>
          </section>

          {tickets.length > 0 && (
            <section className="stack">
              <h3>{tr("طلباتك ومحادثاتك مع الدعم", "Your requests & conversations")}</h3>
              {tickets.map((t, i) => <TicketThread key={t.id} t={t} open={i === 0} label={catLabel[t.category] ?? t.category} onSent={refresh} />)}
            </section>
          )}
        </>
      ) : (
        <div className="banner">{tr("التذاكر بتشتغل بعد ربط المنصة بـ Supabase.", "Tickets work once Supabase is connected.")}</div>
      )}
    </main>
  );
}

/** One request: where it stands, the conversation, and a box to write back. */
function TicketThread({ t, open, label, onSent }: { t: Ticket; open: boolean; label: string; onSent: () => void }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function send() {
    setBusy(true);
    setErr(null);
    try {
      await supportMessage(t.id, text.trim());
      setText("");
      onSent();
    } catch {
      setErr(tr("ما اتبعتتش. جرّب تاني.", "Not sent. Try again."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="card stack" style={{ gap: 10 }} open={open}>
      <summary className="row between wrap" style={{ cursor: "pointer", listStyle: "none" }}>
        <span className="pill">{label}</span>
        <span className={`status ${t.status}`}>{t.status === "open" ? tr("مفتوحة", "Open") : t.status === "answered" ? tr("اترد عليها", "Answered") : tr("اتقفلت", "Closed")}</span>
      </summary>
      <TicketTracker t={t} />
      <TicketChat t={t} side="student" />
      <textarea className="input" rows={2} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} placeholder={t.status === "closed" ? tr("لسه المشكلة موجودة؟ اكتب هنا والطلب هيتفتح تاني…", "Still a problem? Write here to reopen…") : tr("اكتب ردك أو أي تفاصيل زيادة…", "Write a reply or more details…")} />
      {err && <div className="error">{err}</div>}
      <button className="btn primary" disabled={busy || text.trim().length < 2} onClick={send}>{busy ? tr("بيتبعت…", "Sending…") : tr("ابعت", "Send")}</button>
    </details>
  );
}
