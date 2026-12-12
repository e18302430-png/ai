import { useEffect, useRef, useState } from "react";
import { trackProblem, trackVisit } from "../lib/track";
import { inAppBrowser } from "../lib/inApp";
import { isEmail, sendEmailCode, verifyEmailCode } from "../lib/supabase";
import { useT } from "./context";

/**
 * The code was sent and we wait for it. Kept for 50 minutes: inside Instagram/TikTok the page reloads when
 * the student comes back from Gmail — without this they landed on «email» again, asked for a new code
 * (which kills the first one) and then typed the first one → «Token has expired or is invalid».
 */
const PENDING = "tawaqqa.emailCode.v1";
const PENDING_MS = 50 * 60_000;
function readPending(): { email: string; at: number } | null {
  try {
    const p = JSON.parse(localStorage.getItem(PENDING) ?? "null") as { email: string; at: number } | null;
    return p && typeof p.email === "string" && Date.now() - p.at < PENDING_MS ? p : null;
  } catch { return null; }
}
const savePending = (email: string | null) => { try { if (email) localStorage.setItem(PENDING, JSON.stringify({ email, at: Date.now() })); else localStorage.removeItem(PENDING); } catch { /* private mode */ } };

/** «ادخل بالإيميل»: email → 6-digit code → signed in. */
export function EmailLogin() {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const [pending] = useState(readPending);
  const [step, setStep] = useState<"email" | "code">(pending ? "code" : "email");
  const [email, setEmail] = useState(pending?.email ?? "");
  const [canPaste] = useState(() => typeof navigator !== "undefined" && !!navigator.clipboard?.readText);
  const inApp = !!inAppBrowser();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  async function send() {
    setBusy(true);
    setErr(null);
    const { error } = await sendEmailCode(email);
    setBusy(false);
    if (error) {
      const m = error.message || "";
      if (!/rate|seconds|too many/i.test(m)) trackProblem("login_email_send", "signin", m);
      setErr(
        /rate|seconds|too many/i.test(m)
          ? tr("استنى دقيقة وجرّب تاني. لو فضلت، افتح الموقع في Chrome وادخل من هناك.", "Wait a minute and try again, or open the site in Chrome.")
          : /sending|smtp|email/i.test(m) && !/invalid.*email|email.*invalid/i.test(m)
            ? tr("خدمة الإيميل مش قادرة تبعت دلوقتي — جرّب كمان شوية.", "Email service couldn't send right now.")
            : tr("مقدرناش نبعت الكود. اتأكد إن الإيميل مكتوب صح.", "Couldn't send the code. Check the email."),
      );
      return;
    }
    savePending(email);
    trackVisit("otp_sent");
    setStep("code");
    setWait(60);
    setTimeout(() => codeRef.current?.focus(), 50);
  }

  async function verify(value = code) {
    if (value.length < 6) return;
    setBusy(true);
    setErr(null);
    const { error } = await verifyEmailCode(email, value);
    setBusy(false);
    if (error) trackProblem("login_email_code", "signin", error.message);
    if (error) setErr(/expired|invalid/i.test(error.message)
      ? tr(`الكود ده مش شغال. اكتب آخر كود وصلك (كل ما تطلب كود جديد، القديم بيبطل).${inApp ? " ولو دوست على الزرار اللي في الإيميل، توقّع اتفتح في المتصفح وإنت داخل هناك خلاص — كمّل من هناك." : ""} لو لسه مش شغال دوس «ابعت الكود تاني».`, "That code doesn't work — use the latest one (a new code cancels the old), or resend.")
      : tr("محصلش دخول. جرّب تاني، أو افتح الموقع في Chrome.", "Sign-in failed. Try again, or open the site in Chrome."));
    else { savePending(null); trackVisit("otp_ok"); }
    // On success, onAuthStateChange in App takes over.
  }

  if (step === "email")
    return (
      <form className="email-login" onSubmit={(e) => { e.preventDefault(); if (isEmail(email)) send(); }}>
        <input className="input" type="email" inputMode="email" autoComplete="email" dir="ltr" placeholder={tr("إيميلك (Gmail أو أي إيميل)", "Your email")} value={email} onChange={(e) => setEmail(e.target.value)} />
        <button className="btn" disabled={!isEmail(email) || busy}>{busy ? "…" : tr("ابعتلي كود", "Send code")}</button>
        {err && <span className="small" style={{ color: "var(--bad)", gridColumn: "1 / -1" }}>{err}</span>}
      </form>
    );

  return (
    <div className="email-login code">
      <span className="small" style={{ gridColumn: "1 / -1" }}>
        {tr(`بعتنالك كود من 6 أرقام على `, "We sent a 6-digit code to ")}<b dir="ltr">{email}</b>
        {tr(" — لو مش لاقيه بُص في Spam أو Promotions.", " — check Spam/Promotions if you don't see it.")}
        {pending && tr(" (الكود اللي اتبعت قبل كده لسه شغال — مش محتاج تطلب واحد جديد.)", " (The code sent earlier still works.)")}
        {inApp && tr(" 👈 انسخ الكود من الإيميل وارجع هنا الصقه.", " Copy the code from the email and paste it here.")}
      </span>
      <input
        ref={codeRef}
        className="input otp"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={8}
        dir="ltr"
        placeholder="••••••"
        value={code}
        onChange={(e) => {
          // Supabase can be set to 6–8 digit codes; verify automatically at 6 and at 8.
          // Arabic-Indic digits (٠١٢…) are converted, so any phone keyboard works.
          const v = e.target.value.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/\D/g, "").slice(0, 8);
          setCode(v);
          if (v.length === 6 || v.length === 8) verify(v);
        }}
      />
      <button className="btn primary" disabled={code.length < 6 || busy} onClick={() => verify()}>{busy ? "…" : tr("ادخل", "Sign in")}</button>
      {canPaste && code.length < 6 && (
        <button type="button" className="link-btn" style={{ gridColumn: "1 / -1", justifySelf: "start" }} onClick={async () => {
          try {
            const v = (await navigator.clipboard.readText()).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).match(/\d{6,8}/)?.[0];
            if (v) { setCode(v); verify(v); } else setErr(tr("مفيش كود في اللي انت ناسخه — انسخ الأرقام من الإيميل.", "No code in your clipboard."));
          } catch { codeRef.current?.focus(); }
        }}>{tr("📋 الصق الكود", "📋 Paste code")}</button>
      )}
      <span className="row between wrap" style={{ gridColumn: "1 / -1" }}>
        <button className="link-btn muted-link" onClick={() => { savePending(null); setStep("email"); setCode(""); }}>{tr("غيّر الإيميل", "Change email")}</button>
        <button className="link-btn" disabled={wait > 0 || busy} onClick={send}>{wait > 0 ? tr(`ابعت تاني بعد ${wait} ث`, `Resend in ${wait}s`) : tr("ابعت الكود تاني", "Resend code")}</button>
      </span>
      {err && <span className="small" style={{ color: "var(--bad)", gridColumn: "1 / -1" }}>{err}</span>}
    </div>
  );
}
