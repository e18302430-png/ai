import { useEffect, useState } from "react";
import { supportAppeal, supportQuote, supportResolve } from "../lib/api";
import type { Ticket } from "../lib/cloudData";
import { quietEnd, quoteAsk, appealedAs, canAppeal, expiredOf, firstReplyMinutes, fromTeam, isAppeal, leftText, SLA_MS, slaLeft, stepTimes, ticketStep, ticketThread, waitingOnTeam } from "../lib/ticketThread";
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
  const expired = expiredOf(t);
  if (expired) names[4] = lang === "ar" ? "اتقفلت (انتهت المدة)" : "Closed (time's up)";
  return (
    <ol className={`tk-track${compact ? " compact" : ""}${expired ? " expired" : ""}`} aria-label={lang === "ar" ? "حالة الطلب" : "Request status"}>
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

/**
 * ⏳ The 48-hour clock, live: a bar that drains and turns red near the end. The student sees the promise
 * («لو ماتحلتش هتتقفل ومن حقك تتظلم»), the admin sees the deadline.
 */
export function TicketClock({ t, side }: { t: Ticket; side: "student" | "admin" }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const i = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(i);
  }, []);
  const left = slaLeft(t, now);
  if (left === null) return null;
  const pct = Math.max(0, Math.min(100, (left / SLA_MS) * 100));
  const tone = left <= 6 * 3_600_000 ? "hot" : left <= 12 * 3_600_000 ? "warm" : "ok";
  const theirMove = fromTeam(t) && !ticketThread(t).some((m) => m.by === "student");
  const text = side === "admin"
    ? (ar ? `⏳ ${leftText(left, lang)} على المهلة${tone === "hot" ? " — حلّها دلوقتي!" : ""}` : `⏳ ${leftText(left, lang)} on the deadline`)
    : theirMove
      ? (ar ? `💬 المحادثة مفتوحة — ${leftText(left, lang)}. رد علينا هنا.` : `💬 Open — ${leftText(left, lang)}. Reply here.`)
      : (ar ? `⏳ وعدنا: نحلها في 48 ساعة — ${leftText(left, lang)}. لو ماتحلتش هتتقفل لوحدها ومن حقك تقدّم تظلم رسمي.` : `⏳ Our promise: solved within 48 h — ${leftText(left, lang)}. If not, it closes and you may file a formal appeal.`);
  return (
    <div className={`tk-clock ${tone}`} role="timer" aria-label={text}>
      <span>{text}</span>
      <i style={{ width: `${pct}%` }} />
    </div>
  );
}

/**
 * Closed by the clock, unsolved: says so plainly and offers the formal appeal (once). An appeal is a new,
 * flagged request that goes straight to the admins with a fresh 48 hours.
 */
export function ExpiredBox({ t, onDone }: { t: Ticket; onDone: () => void }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const e = expiredOf(t);
  if (!e) return null;
  if (quietEnd(t)) return <div className="tk-expired calm"><b>💬 {tr("المحادثة اتقفلت", "Conversation closed")}</b><span>{tr("لو عايز تكلمنا تاني، ابعت رسالة جديدة من «الدعم» وهنرد عليك 🙏", "Write a new message from Support any time.")}</span></div>;
  const why = e.reason === "not_confirmed" ? tr("الفريق قال إنها اتحلت ومأكدتش خلال المدة.", "The team marked it solved and you didn't confirm in time.") : tr("عدّت 48 ساعة ومشكلتك ماتحلتش — ودي غلطتنا مش غلطتك.", "48 hours passed without a fix — that's on us.");
  async function send() {
    setBusy(true);
    setMsg(null);
    try {
      await supportAppeal(t.id, text.trim());
      setMsg({ ok: true, text: tr("📜 تظلمك وصل للإدارة مباشرة ✅ هتلاقيه فوق كطلب جديد وتتابع كل خطوة فيه.", "📜 Your appeal reached the admins ✅") });
      setTimeout(onDone, 1500);
    } catch {
      setMsg({ ok: false, text: tr("ما اتبعتش. جرّب تاني.", "Not sent. Try again.") });
    } finally {
      setBusy(false);
    }
  }
  if (isAppeal(t)) return <div className="tk-expired"><b>⏱️ {tr("التظلم اتقفل لانتهاء المدة", "The appeal timed out")}</b><span>{tr("الإدارة اتبلّغت بالاسم وهتتواصل معاك بنفسها 🙏", "The admins were told by name and will contact you.")}</span></div>;
  return (
    <div className="tk-expired">
      <b>⏱️ {tr("اتقفلت تلقائيًا لانتهاء مدة الـ48 ساعة", "Closed automatically after 48 hours")}</b>
      <span>{why}</span>
      {appealedAs(t) ? (
        <span className="small">📜 {tr("قدّمت تظلم رسمي على الطلب ده — تابعه فوق.", "You filed a formal appeal — follow it above.")}</span>
      ) : canAppeal(t) && !open ? (
        <button className="btn primary" onClick={() => setOpen(true)}>📜 {tr("قدّم تظلم رسمي", "File a formal appeal")}</button>
      ) : canAppeal(t) ? (
        <div className="stack" style={{ gap: 8 }}>
          <span className="small muted">{tr("اكتب إيه اللي لسه مشكلة وإيه اللي محتاجه. التظلم بيروح للإدارة مباشرة كأولوية، وليه 48 ساعة جديدة.", "Say what's still wrong and what you need. It goes straight to the admins with a fresh 48 hours.")}</span>
          <textarea className="input" rows={3} maxLength={3800} value={text} onChange={(ev) => setText(ev.target.value)} placeholder={tr("نص التظلم…", "Your appeal…")} />
          <div className="row wrap" style={{ gap: 8 }}>
            <button className="btn primary grow" disabled={busy || text.trim().length < 5} onClick={send}>{busy ? tr("بيتبعت…", "Sending…") : tr("📜 ابعت التظلم", "📜 Send appeal")}</button>
            <button className="btn" disabled={busy} onClick={() => setOpen(false)}>{tr("إلغاء", "Cancel")}</button>
          </div>
        </div>
      ) : null}
      {msg && <div className={msg.ok ? "banner small" : "error small"} role="status">{msg.text}</div>}
    </div>
  );
}

/**
 * «⭐ ننشر كلامك؟» — the team asked to show what the student wrote at the top of توقّع (first name only).
 * Nothing goes public until they tap «موافق» here; «لأ» keeps it private, no questions asked.
 */
export function QuoteConsent({ t, onDone }: { t: Ticket; onDone: () => void }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const ask = quoteAsk(t);
  const [rating, setRating] = useState(5);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!ask) return null;
  async function answer(ok: boolean) {
    setBusy(true);
    setErr(null);
    try {
      await supportQuote(t.id, ok, ok ? rating : undefined);
      onDone();
    } catch {
      setErr(tr("ما اتبعتش. جرّب تاني.", "Not sent. Try again."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="tk-quote" role="group" aria-label={tr("ننشر كلامك؟", "Share your words?")}>
      <b>⭐ {tr("ننشر كلامك في أول صفحة توقّع؟", "Show your words on Tawaqqa's front page?")}</b>
      <blockquote>«{ask.text}»</blockquote>
      <span className="small muted">{tr("هيظهر باسمك الأول بس — من غير رقمك ولا إيميلك. وتقدر تطلب نشيله في أي وقت.", "Shown with your first name only — never your number or email. Ask us to remove it any time.")}</span>
      <div className="tk-stars" role="radiogroup" aria-label={tr("تقييمك لتوقّع", "Your rating")}>
        {[1, 2, 3, 4, 5].map((n) => <button key={n} role="radio" aria-checked={rating === n} className={n <= rating ? "on" : ""} onClick={() => setRating(n)} aria-label={`${n}`}>★</button>)}
      </div>
      <div className="row wrap" style={{ gap: 8 }}>
        <button className="btn primary grow" disabled={busy} onClick={() => answer(true)}>✅ {tr("موافق تنشروه", "Yes, share it")}</button>
        <button className="btn grow" disabled={busy} onClick={() => answer(false)}>{tr("لأ، خليه بيننا", "No, keep it private")}</button>
      </div>
      {err && <div className="error small">{err}</div>}
    </div>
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
      {err && <div className="error" role="alert">{err}</div>}
    </div>
  );
}
