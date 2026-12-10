import { useEffect, useRef, useState } from "react";
import { trackProblem } from "../lib/track";
import { isEmail, sendEmailCode, verifyEmailCode } from "../lib/supabase";
import { useT } from "./context";

/** «ادخل بالإيميل»: email → 6-digit code → signed in. */
export function EmailLogin() {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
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
          ? tr("استنى دقيقة قبل ما تطلب كود تاني.", "Wait a minute before requesting another code.")
          : /sending|smtp|email/i.test(m) && !/invalid.*email|email.*invalid/i.test(m)
            ? tr(`خدمة الإيميل مش قادرة تبعت دلوقتي — جرّب كمان شوية. (${m})`, `Email service couldn't send right now. (${m})`)
            : tr(`مقدرناش نبعت الكود. اتأكد من الإيميل. (${m})`, `Couldn't send the code. Check the email. (${m})`),
      );
      return;
    }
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
    if (error) setErr(/expired|invalid/i.test(error.message) ? tr("الكود غلط أو انتهى. اكتب آخر كود وصلك، أو دوس «ابعت الكود تاني».", "Wrong or expired code — use the latest one or resend.") : tr(`محصلش دخول. (${error.message})`, `Sign-in failed. (${error.message})`));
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
      <span className="row between wrap" style={{ gridColumn: "1 / -1" }}>
        <button className="link-btn muted-link" onClick={() => { setStep("email"); setCode(""); }}>{tr("غيّر الإيميل", "Change email")}</button>
        <button className="link-btn" disabled={wait > 0 || busy} onClick={send}>{wait > 0 ? tr(`ابعت تاني بعد ${wait} ث`, `Resend in ${wait}s`) : tr("ابعت الكود تاني", "Resend code")}</button>
      </span>
      {err && <span className="small" style={{ color: "var(--bad)", gridColumn: "1 / -1" }}>{err}</span>}
    </div>
  );
}
