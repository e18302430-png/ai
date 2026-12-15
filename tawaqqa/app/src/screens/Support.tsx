import { useEffect, useRef, useState } from "react";
import { PushCard } from "../ui/PushCard";
import { SUPPORT_WHATSAPP, waLink } from "../lib/config";
import { supportMessage, supportRead } from "../lib/api";
import { quietEnd, expiredOf, fromTeam, isAppeal, ticketStep, unreadForStudent } from "../lib/ticketThread";
import { createTicket, myTickets, type Ticket } from "../lib/cloudData";
import { cloud } from "../lib/supabase";
import { Mascot } from "../ui/art";
import { useT } from "../ui/context";
import { QuoteConsent, ExpiredBox, ResolveGate, TicketChat, TicketClock, TicketLive, TicketTracker } from "../ui/TicketChat";

const CATS = ["bug", "payment", "analysis", "suggestion", "other"] as const;

export function Support({ whatsapp, focus }: { whatsapp: string | null; focus?: string }) {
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
    // The email/Telegram link brought us here: it's been used.
    try {
      localStorage.removeItem("tw_support_link");
    } catch {
      /* ignore */
    }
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
      {cloud && <PushCard where="support" />}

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
                <button key={c} className={cat === c ? "pill brand" : "pill"} aria-pressed={cat === c} style={{ border: 0, cursor: "pointer" }} onClick={() => setCat(c)}>{catLabel[c]}</button>
              ))}
            </div>
            <textarea className="input" aria-label={tr("اكتب المشكلة", "Describe the problem")} maxLength={4000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={tr("اكتب المشكلة بالتفصيل… (إيه اللي حصل، وفي أنهي صفحة)", "Describe the problem… (what happened, on which page)")} />
            {state === "sent" && <div className="banner" role="status">{tr("وصلتنا ✅ تابع حالة طلبك والرد تحت، وهيوصلك كمان على الإيميل.", "Received ✅ Follow its status and the reply below; you'll also get an email.")}</div>}
            {state === "error" && <div className="error" role="alert">{tr("ما اتبعتتش. جرّب تاني أو كلّمنا واتساب.", "Not sent. Try again or use WhatsApp.")}</div>}
            <button className="btn primary" disabled={message.trim().length < 5 || state === "sending"} onClick={send}>{tr("ابعت", "Send")}</button>
          </section>

          {tickets.length > 0 && (
            <section className="stack">
              <h3>{tr("طلباتك ومحادثاتك مع الدعم", "Your requests & conversations")}</h3>
              {[...tickets].sort((a, b) => Number(a.status === "closed") - Number(b.status === "closed")).map((t, i) => (
                <TicketThread key={t.id} t={t} open={focus ? t.id === focus : i === 0 && t.status !== "closed"} focus={t.id === focus} label={catLabel[t.category] ?? t.category} onSent={refresh} />
              ))}
            </section>
          )}
        </>
      ) : (
        <div className="banner">{tr("التذاكر بتشتغل بعد ربط المنصة بـ Supabase.", "Tickets work once Supabase is connected.")}</div>
      )}
    </main>
  );
}

/** One request: where it stands (5 steps + a live line), the conversation, and what the student can do now. */
function TicketThread({ t, open, focus, label, onSent }: { t: Ticket; open: boolean; focus: boolean; label: string; onSent: () => void }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(open);
  const [reopen, setReopen] = useState(false);
  const ref = useRef<HTMLDetailsElement>(null);
  const step = ticketStep(t);
  const unread = unreadForStudent(t);
  useEffect(() => {
    if (focus) ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [focus]);
  // Opening it = read: the team sees «👁️ الطالب شاف ردك».
  useEffect(() => {
    if (isOpen && unread) void supportRead(t.id);
  }, [isOpen, unread, t.id]);
  async function send() {
    setBusy(true);
    setErr(null);
    try {
      await supportMessage(t.id, text.trim());
      setText("");
      setReopen(false);
      onSent();
    } catch {
      setErr(tr("ما اتبعتتش. جرّب تاني.", "Not sent. Try again."));
    } finally {
      setBusy(false);
    }
  }
  const expired = expiredOf(t);
  const pill = expired && quietEnd(t) ? tr("💬 اتقفلت", "💬 Closed") : expired ? tr("⏱️ انتهت المدة", "⏱️ Timed out") : step === 4 ? tr("✅ اتحلّت", "✅ Solved") : step === 3 ? tr("🔔 مستنيين تأكيدك", "🔔 Confirm") : unread ? tr("💬 رد جديد", "💬 New reply") : tr("🛠️ شغّالين عليها", "🛠️ In progress");
  return (
    <details ref={ref} className={`card stack${focus ? " tk-focus" : ""}`} style={{ gap: 10 }} open={isOpen} onToggle={(e) => setIsOpen((e.target as HTMLDetailsElement).open)}>
      <summary className="row between wrap" style={{ cursor: "pointer", listStyle: "none", gap: 8 }}>
        <span className="row" style={{ gap: 6 }}>
          <span className={`pill${isAppeal(t) ? " appeal" : ""}`}>{isAppeal(t) ? tr("📜 تظلم رسمي", "📜 Formal appeal") : fromTeam(t) ? tr("📩 من فريق توقّع", "📩 From the team") : label}</span>
          <span className="muted tiny">{t.message.slice(0, 40)}{t.message.length > 40 ? "…" : ""}</span>
        </span>
        <span className={`status ${t.status}`}>{pill}</span>
      </summary>
      <TicketTracker t={t} />
      {expired ? null : <TicketLive t={t} />}
      <TicketClock t={t} side="student" />
      <TicketChat t={t} side="student" />
      <QuoteConsent t={t} onDone={onSent} />
      {expired ? (
        <ExpiredBox t={t} onDone={onSent} />
      ) : step === 3 ? (
        <ResolveGate t={t} onDone={onSent} />
      ) : step === 4 && !reopen ? (
        <div className="row between wrap" style={{ gap: 8 }}>
          <span className="muted small">{(t.context as { resolved?: { rating?: number | null } }).resolved?.rating ? `${tr("تقييمك", "Your rating")}: ${"★".repeat((t.context as { resolved: { rating: number } }).resolved.rating)}` : tr("المحادثة اتقفلت بعد ما أكّدت إنها اتحلت.", "Closed after you confirmed.")}</span>
          <button className="btn" onClick={() => setReopen(true)}>{tr("المشكلة رجعت؟", "Problem's back?")}</button>
        </div>
      ) : (
        <>
          <textarea className="input" aria-label={tr("ردّك", "Your reply")} rows={2} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} placeholder={step === 4 ? tr("إيه اللي رجع تاني؟ المحادثة هتتفتح والفريق هيكمّل…", "What came back? It reopens…") : tr("اكتب ردك أو أي تفاصيل زيادة…", "Write a reply or more details…")} />
          {err && <div className="error" role="alert">{err}</div>}
          <button className="btn primary" disabled={busy || text.trim().length < 2} onClick={send}>{busy ? tr("بيتبعت…", "Sending…") : tr("ابعت", "Send")}</button>
        </>
      )}
    </details>
  );
}
