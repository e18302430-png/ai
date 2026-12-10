import { useState } from "react";
import { supportResolve } from "../lib/api";
import type { Ticket } from "../lib/cloudData";
import { firstReplyMinutes, stepTimes, ticketStep, ticketThread, waitingOnTeam } from "../lib/ticketThread";
import { useT } from "./context";

const when = (iso: string, lang: string) => new Date(iso).toLocaleString(lang === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const clock = (iso: string, lang: string) => new Date(iso).toLocaleTimeString(lang === "ar" ? "ar-EG" : "en-GB", { hour: "numeric", minute: "2-digit" });
/** «من ٣ دقايق» — how long ago, the way people say it. */
export function ago(iso: string, lang: string): string {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  const ar = lang === "ar";
  if (m < 1) return ar ? "دلوقتي" : "just now";
  if (m < 60) return ar ? `من ${m.toLocaleString("ar-EG")} ${m === 1 ? "دقيقة" : m <= 10 ? "دقايق" : "دقيقة"}` : `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return ar ? `من ${h.toLocaleString("ar-EG")} ${h === 1 ? "ساعة" : h <= 10 ? "ساعات" : "ساعة"}` : `${h} h ago`;
  return when(iso, lang);
}

/** Step names for the five-step road. */
export function stepNames(lang: string): string[] {
  const ar = lang === "ar";
  return ar ? ["اتبعتت", "الفريق شافها", "اتردّ عليك", "مستنيين تأكيدك", "اتحلّت"] : ["Sent", "Seen", "Answered", "Your OK", "Solved"];
}

/** One live sentence: what is happening with this request right now. */
export function liveLine(t: Ticket, lang: string): { icon: string; text: string } {
  const ar = lang === "ar";
  const step = ticketStep(t);
  const at = stepTimes(t);
  const thread = ticketThread(t);
  const lastStudent = [...thread].reverse().find((m) => m.by === "student");
  const mins = firstReplyMinutes(t);
  if (step === 4) return { icon: "✅", text: ar ? `اتحلّت — إنت أكّدت ${ago(at[4] ?? t.created_at, lang)}.` : `Solved — you confirmed ${ago(at[4] ?? t.created_at, lang)}.` };
  if (step === 3) return { icon: "🔔", text: ar ? "الفريق بيقول إن مشكلتك اتحلت. محتاجين تأكيدك عشان نقفلها." : "The team says it's solved. Confirm so we can close it." };
  if (step === 2) return { icon: "💬", text: ar ? `الفريق رد عليك${mins ? ` في ${mins.toLocaleString("ar-EG")} دقيقة` : ""}. جرّب وقولّهم النتيجة.` : `The team answered${mins ? ` in ${mins} min` : ""}. Try it and tell them.` };
  if (waitingOnTeam(t)) return { icon: "⏳", text: ar ? `ردك وصلهم ${ago(lastStudent?.at ?? t.created_at, lang)}. الفريق هيكمّل معاك هنا.` : `They got your reply ${ago(lastStudent?.at ?? t.created_at, lang)}.` };
  if (step === 1) return { icon: "👀", text: ar ? `فريق الدعم فتح رسالتك ${ago(at[1] ?? t.created_at, lang)} وبيشتغل عليها.` : `The team opened it ${ago(at[1] ?? t.created_at, lang)} and is on it.` };
  return { icon: "📨", text: ar ? `وصلت ${ago(t.created_at, lang)}. أول ما حد من الفريق يفتحها هتشوفها هنا على طول.` : `Sent ${ago(t.created_at, lang)}. You'll see here the moment the team opens it.` };
}

/** Where the support request is now, with when each step happened. */
export function TicketTracker({ t, compact }: { t: Ticket; compact?: boolean }) {
  const { lang } = useT();
  const step = ticketStep(t);
  const times = stepTimes(t);
  const names = stepNames(lang);
  if (waitingOnTeam(t)) names[1] = lang === "ar" ? "مستنية ردهم" : "Waiting";
  return (
    <ol className={`tk-track${compact ? " compact" : ""}`} aria-label={lang === "ar" ? "حالة الطلب" : "Request status"}>
      {names.map((s, i) => (
        <li key={i} className={i < step || step === 4 ? "done" : i === step ? "now" : ""}>
          <span className="dot">{i < step || step === 4 ? "✓" : (i + 1).toLocaleString(lang === "ar" ? "ar-EG" : "en")}</span>
          <span className="lbl">{s}</span>
          {!compact && times[i] && i <= step && <span className="tm">{clock(times[i]!, lang)}</span>}
        </li>
      ))}
    </ol>
  );
}

/** The live sentence under the tracker. */
export function TicketLive({ t }: { t: Ticket }) {
  const { lang } = useT();
  const l = liveLine(t, lang);
  const step = ticketStep(t);
  return (
    <div className={`tk-live s${step}`} role="status">
      <span className="pulse" aria-hidden />
      <span>{l.icon} {l.text}</span>
    </div>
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

/**
 * «مشكلتك اتحلت؟» — mandatory: while the team says it's solved, this replaces the reply box.
 * Yes closes it (with an optional rating); no needs a word on what is still wrong and reopens it.
 */
export function ResolveGate({ t, onDone }: { t: Ticket; onDone: () => void }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [mode, setMode] = useState<"ask" | "yes" | "no">("ask");
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function send(solved: boolean) {
    setBusy(true);
    setErr(null);
    try {
      await supportResolve(t.id, solved, solved ? undefined : text.trim(), solved && rating ? rating : undefined);
      onDone();
    } catch {
      setErr(tr("ما اتبعتش. جرّب تاني.", "Not sent. Try again."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="tk-gate" role="group" aria-label={tr("تأكيد حل المشكلة", "Confirm the fix")}>
      <b className="q">🔔 {tr("مشكلتك اتحلت فعلًا؟", "Is your problem really solved?")}</b>
      <span className="muted small">{tr("المحادثة مش هتتقفل غير لما إنت تأكد. ولو لسه، الفريق هيكمّل معاك على طول.", "It closes only when you confirm. If not, the team carries on right away.")}</span>
      {mode === "ask" && (
        <div className="row wrap" style={{ gap: 8 }}>
          <button className="btn primary grow" onClick={() => setMode("yes")}>✅ {tr("أيوه اتحلت", "Yes, solved")}</button>
          <button className="btn grow" onClick={() => setMode("no")}>❌ {tr("لسه موجودة", "Not yet")}</button>
        </div>
      )}
      {mode === "yes" && (
        <div className="stack" style={{ gap: 8 }}>
          <span className="small">{tr("قيّم الدعم (اختياري):", "Rate the support (optional):")}</span>
          <div className="tk-stars" role="radiogroup">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} role="radio" aria-checked={rating === n} className={n <= rating ? "on" : ""} onClick={() => setRating(n)} aria-label={`${n}`}>★</button>
            ))}
          </div>
          <div className="row wrap" style={{ gap: 8 }}>
            <button className="btn primary grow" disabled={busy} onClick={() => send(true)}>{busy ? tr("بيتبعت…", "Sending…") : tr("✅ تمام، اقفل المحادثة", "✅ Close it")}</button>
            <button className="btn" disabled={busy} onClick={() => setMode("ask")}>{tr("رجوع", "Back")}</button>
          </div>
        </div>
      )}
      {mode === "no" && (
        <div className="stack" style={{ gap: 8 }}>
          <textarea className="input" rows={2} maxLength={4000} autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder={tr("إيه اللي لسه مش شغال؟ (لازم تكتب عشان الفريق يكمّل)", "What still doesn't work? (required)")} />
          <div className="row wrap" style={{ gap: 8 }}>
            <button className="btn primary grow" disabled={busy || text.trim().length < 2} onClick={() => send(false)}>{busy ? tr("بيتبعت…", "Sending…") : tr("ابعت للفريق", "Send to the team")}</button>
            <button className="btn" disabled={busy} onClick={() => setMode("ask")}>{tr("رجوع", "Back")}</button>
          </div>
        </div>
      )}
      {err && <div className="error">{err}</div>}
    </div>
  );
}
