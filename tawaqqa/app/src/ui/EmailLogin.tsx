import { useEffect, useRef, useState } from "react";
import { trackProblem, trackVisit } from "../lib/track";
import { inAppBrowser } from "../lib/inApp";
import { isEmail, passwordSignIn, sendEmailCode, supabase, verifyEmailCode } from "../lib/supabase";
import { passwordSignUp } from "../lib/api";
import { PHONE_LOGIN, phoneAlias } from "../lib/phoneLogin";
import { normalizeEgyptPhone } from "../lib/supabase";
import { SUPPORT_WHATSAPP, waLink } from "../lib/config";
import { useT } from "./context";
import { EmailField } from "./EmailField";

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
/** How this device signed in last time: an older email student never lands on «📱» and makes a 2nd, empty account. */
const VIA = "tawaqqa.loginVia";
const lastVia = (): "phone" | "email" | null => { try { const v = localStorage.getItem(VIA); return v === "phone" || v === "email" ? v : null; } catch { return null; } };
const rememberVia = (v: "phone" | "email") => { try { localStorage.setItem(VIA, v); } catch { /* private mode */ } };
const savePending = (email: string | null) => { try { if (email) localStorage.setItem(PENDING, JSON.stringify({ email, at: Date.now() })); else localStorage.removeItem(PENDING); } catch { /* private mode */ } };

/** Off with VITE_PASSWORD_LOGIN=0: back to the code only. */
const PASSWORD_LOGIN = (import.meta.env.VITE_PASSWORD_LOGIN as string | undefined) !== "0";

/**
 * «ادخل بالإيميل». First: email + password, one button that signs in or creates the account (no email is
 * sent: the mail service allows ~60 a day and new students got stuck once it ran out). The 6-digit code
 * stays one tap away for older accounts and a forgotten password.
 */
export function EmailLogin() {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const [pending] = useState(readPending);
  const [step, setStep] = useState<"password" | "email" | "code">(pending ? "code" : PASSWORD_LOGIN ? "password" : "email");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  /** Set the typed password once the code is verified (an account that had none, or a forgotten one). */
  const [keepPassword, setKeepPassword] = useState(false);
  /** The email already has an account and the password didn't match: offer the code as a choice, never send it alone. */
  const [exists, setExists] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [email, setEmail] = useState(pending?.email ?? "");
  /** «📱 رقم الموبايل» (default) or «✉️ إيميل» on the password form. */
  const [via, setVia] = useState<"phone" | "email">(() => (PHONE_LOGIN ? lastVia() ?? (pending ? "email" : "phone") : "email"));
  const [phone, setPhone] = useState("");
  const byPhone = via === "phone";
  const idOk = byPhone ? !!normalizeEgyptPhone(phone) : isEmail(email);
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

  async function withPassword() {
    setBusy(true);
    setErr(null);
    setExists(false);
    const mail = byPhone ? phoneAlias(phone) ?? "" : email.trim().toLowerCase();
    const first = await passwordSignIn(mail, password);
    if (!first.error) { setBusy(false); rememberVia(via); trackVisit(byPhone ? "phone_login" : "pw_login"); return; } // App's onAuthStateChange takes over
    const made = await passwordSignUp(mail, password, byPhone ? phone : undefined);
    if (made === "ok") {
      const again = await passwordSignIn(mail, password);
      setBusy(false);
      if (again.error) { trackProblem("login_password", "signin", again.error.message); setErr(tr("الحساب اتعمل بس الدخول وقف. جرّب «ادخل» تاني.", "Account made but sign-in failed. Try again.")); }
      else { rememberVia(via); trackVisit(byPhone ? "phone_signup" : "pw_signup"); }
      return;
    }
    setBusy(false);
    if (made === "exists" && byPhone) {
      // No email and no SMS for a phone account: the right password, or support on WhatsApp gives a temporary one.
      trackVisit("phone_exists");
      setErr(tr("الرقم ده عليه حساب قبل كده. اكتب كلمة السر الصح. نسيتها؟ كلّمنا على واتساب وهنبعتلك كلمة سر جديدة.", "This number already has an account. Type the right password, or message us on WhatsApp for a new one."));
      setExists(true);
      return;
    }
    if (made === "phone_on_email") {
      // This number is saved on an older email account: that's where their subjects and subscription are.
      trackVisit("phone_on_email");
      setVia("email");
      setErr(tr("الرقم ده متسجل على حساب عندك بالإيميل — ادخل بالإيميل بتاعك عشان تلاقي موادك واشتراكك.", "This number belongs to your email account — sign in with your email to find your subjects."));
      return;
    }
    if (made === "network") {
      // A blip in the connection: stay on the same way in (switching to email would make a second, empty account).
      setErr(tr("النت فصل لحظة. اتأكد من النت ودوس تاني.", "The connection dropped. Check it and try again."));
      return;
    }
    if (made === "error" && byPhone) {
      // Phone sign-up couldn't be made right now: email still works, never a dead end.
      trackProblem("login_phone", "signin", first.error.message);
      setVia("email");
      setErr(tr("الدخول بالرقم مش شغال دلوقتي. ادخل بالإيميل وكلمة سر بدل كده.", "Phone sign-in isn't working right now. Use your email and a password instead."));
      return;
    }
    if (made === "bad_phone") { setErr(tr("الرقم مش مظبوط. اكتب رقم موبايل مصري (01…).", "Enter an Egyptian mobile number (01…).")); return; }
    if (made === "exists") {
      // An older account (made with a code, no password) or a forgotten password: send the code right away;
      // once it's entered, the password just typed becomes this account's password (next time: no email).
      setKeepPassword(true);
      // The email service fails often: no automatic code. Say plainly what to do, with the code as a choice.
      trackVisit("pw_exists");
      setErr(tr("الإيميل ده عليه حساب قبل كده. اكتب كلمة السر الصح. لو كنت داخل قبل كده بجوجل، دوس «Continue with Google» فوق بنفس الإيميل.", "This email already has an account. Type the right password, or use «Continue with Google» with the same email."));
      setExists(true);
    }
    else if (made === "off") { setStep("email"); }
    else if (made === "rate_limited") setErr(tr("اتعمل حسابات كتير من نفس الشبكة. استنى شوية أو جرّب من نت تاني.", "Too many sign-ups from this network. Try a bit later."));
    else { trackProblem("login_password", "signin", first.error.message); setErr(tr("محصلش دخول. اتأكد من النت وجرّب تاني.", "Couldn't sign in. Check your connection and try again.")); }
  }

  async function send(why?: string) {
    setNote(why ?? null);
    setBusy(true);
    setErr(null);
    const { error } = await sendEmailCode(email);
    setBusy(false);
    if (error) {
      const m = error.message || "";
      if (!/rate|seconds|too many/i.test(m)) trackProblem("login_email_send", "signin", m);
      if (why) {
        // An older code-only account and the email can't go out: Google with the same address opens the same account.
        setErr(inApp
          ? tr("الإيميل ده متسجل قبل كده بالكود، والإيميلات واقفة دلوقتي. افتح الموقع في Chrome ودوس «Continue with Google» بنفس الإيميل، هيدخلك على حسابك نفسه.", "This email has an older account and email is down right now. Open the site in Chrome and use Google with the same email: it opens the same account.")
          : tr("الإيميل ده متسجل قبل كده بالكود، والإيميلات واقفة دلوقتي. دوس «Continue with Google» فوق بنفس الإيميل، هيدخلك على حسابك نفسه من غير كود.", "This email has an older account and email is down right now. Use «Continue with Google» above with the same email: it opens the same account."));
        return;
      }
      if (PASSWORD_LOGIN && !/rate|seconds|too many/i.test(m) && !/invalid.*email|email.*invalid/i.test(m)) {
        // The code can't be sent: a password account needs no email at all, so don't leave the student stuck here.
        setStep("password");
        setErr(tr("الكود مش قادر يتبعت دلوقتي. ادخل بكلمة سر بدل الكود: اكتب إيميلك وكلمة سر جديدة ودوس «ادخل»، من غير أي إيميل.", "We can't send codes right now. Use a password instead: no email needed."));
        return;
      }
      setErr(
        /rate|seconds|too many/i.test(m)
          ? (PASSWORD_LOGIN ? tr("الإيميلات زحمة دلوقتي. ادخل بكلمة سر بدل الكود: دوس «🔑 ادخل بكلمة سر» تحت.", "Email is busy right now: use a password instead (below).") : tr("استنى دقيقة وجرّب تاني. لو فضلت، افتح الموقع في Chrome وادخل من هناك.", "Wait a minute and try again, or open the site in Chrome."))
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
    else {
      savePending(null);
      rememberVia("email");
      trackVisit("otp_ok");
      if (keepPassword && password.length >= 6) void supabase?.auth.updateUser({ password }).then(({ error: e }) => { if (!e) trackVisit("pw_set"); }, () => {});
    }
    // On success, onAuthStateChange in App takes over.
  }

  if (step === "password")
    return (
      <form className="email-login pw" onSubmit={(e) => { e.preventDefault(); if (idOk && password.length >= 6) withPassword(); }}>
        {PHONE_LOGIN && (
          <div className="ob-seg login-via" role="radiogroup" aria-label={tr("تدخل بإيه؟", "Sign in with")} style={{ gridColumn: "1 / -1" }}>
            <button type="button" role="radio" aria-checked={byPhone} onClick={() => { setVia("phone"); setErr(null); setExists(false); }}>📱 {tr("رقم الموبايل", "Phone")}</button>
            <button type="button" role="radio" aria-checked={!byPhone} onClick={() => { setVia("email"); setErr(null); setExists(false); }}>✉️ {tr("الإيميل", "Email")}</button>
          </div>
        )}
        {byPhone ? (
          <div className="ob-phone" dir="ltr" style={{ gridColumn: "1 / -1" }}>
            <span aria-hidden>🇪🇬 +20</span>
            <input className="input" type="tel" inputMode="tel" autoComplete="tel" placeholder="01xxxxxxxxx" value={phone} onChange={(e) => setPhone(e.target.value)} aria-label={tr("رقم موبايلك", "Your mobile number")} />
            {normalizeEgyptPhone(phone) && <i aria-label={tr("رقم صحيح", "valid")}>✓</i>}
          </div>
        ) : <EmailField value={email} onChange={setEmail} style={{ gridColumn: "1 / -1" }} />}
        <span className="pw-field" style={{ gridColumn: "1 / -1", position: "relative", display: "block" }}>
          <input className="input" type={show ? "text" : "password"} aria-label={tr("كلمة السر", "Password")} autoComplete="current-password" dir="ltr" placeholder={tr("كلمة سر (6 حروف أو أرقام على الأقل)", "Password (6+ characters)")} value={password} onChange={(e) => setPassword(e.target.value)} style={{ width: "100%", paddingRight: 44 }} />
          <button type="button" className="link-btn" onClick={() => setShow((x) => !x)} style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)" }} aria-label={tr("اظهر كلمة السر", "Show password")} aria-pressed={show}>{show ? "🙈" : "👁️"}</button>
        </span>
        <button className="btn primary" style={{ gridColumn: "1 / -1" }} disabled={!idOk || password.length < 6 || busy}>{busy ? "…" : tr("ادخل ← (لو جديد هنعملك حساب على طول)", "Continue (new? we'll create your account)")}</button>
        {err && <span className="small" role="alert" style={{ color: "var(--bad)", gridColumn: "1 / -1" }}>{err}</span>}
        {exists && byPhone && SUPPORT_WHATSAPP && <a className="btn ghost" style={{ gridColumn: "1 / -1" }} href={waLink(SUPPORT_WHATSAPP, `أهلًا فريق توقّع، نسيت كلمة السر. رقمي اللي سجّلت بيه: ${phone}`)} target="_blank" rel="noreferrer">💬 {tr("نسيت كلمة السر؟ كلّمنا على واتساب", "Forgot it? WhatsApp us")}</a>}
        {exists && !byPhone && <button type="button" className="btn ghost" style={{ gridColumn: "1 / -1" }} disabled={busy} onClick={() => { setExists(false); void send(tr("بعتنالك كود على الإيميل مرة واحدة، وبعده تدخل بكلمة السر اللي كتبتها على طول.", "We sent a one-time code; after it, your password works.")); }}>{tr("نسيت كلمة السر؟ ابعتلي كود على الإيميل", "Forgot it? Email me a code")}</button>}
        {!exists && !byPhone && <button type="button" className="link-btn muted-link" style={{ gridColumn: "1 / -1", justifySelf: "start" }} onClick={() => { setErr(null); setStep("email"); }}>{tr("ادخل بكود على الإيميل بدل كلمة السر", "Sign in with an email code instead")}</button>}
      </form>
    );

  if (step === "email")
    return (
      <form className="email-login" onSubmit={(e) => { e.preventDefault(); if (isEmail(email)) send(); }}>
        <EmailField value={email} onChange={setEmail} />
        <button className="btn" disabled={!isEmail(email) || busy}>{busy ? "…" : tr("ابعتلي كود", "Send code")}</button>
        {err && <span className="small" role="alert" style={{ color: "var(--bad)", gridColumn: "1 / -1" }}>{err}</span>}
        {PASSWORD_LOGIN && <button type="button" className="link-btn" style={{ gridColumn: "1 / -1", justifySelf: "start" }} onClick={() => { setErr(null); setStep("password"); }}>{tr("🔑 ادخل بكلمة سر (من غير ما تستنى إيميل)", "🔑 Use a password instead (no email wait)")}</button>}
      </form>
    );

  return (
    <div className="email-login code">
      {note && <span className="small" style={{ gridColumn: "1 / -1", fontWeight: 700 }}>{note}</span>}
      <span className="small" style={{ gridColumn: "1 / -1" }}>
        {tr(`بعتنالك كود من 6 أرقام على `, "We sent a 6-digit code to ")}<b dir="ltr">{email}</b>
        {tr(" — لو مش لاقيه بُص في Spam أو Promotions.", " — check Spam/Promotions if you don't see it.")}
        {pending && tr(" (الكود اللي اتبعت قبل كده لسه شغال — مش محتاج تطلب واحد جديد.)", " (The code sent earlier still works.)")}
        {inApp && tr(" 👈 انسخ الكود من الإيميل وارجع هنا الصقه.", " Copy the code from the email and paste it here.")}
      </span>
      <input
        ref={codeRef}
        className="input otp"
        aria-label={tr("الكود اللي وصلك", "The code you received")}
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
        <button className="link-btn" disabled={wait > 0 || busy} onClick={() => send()}>{wait > 0 ? tr(`ابعت تاني بعد ${wait} ث`, `Resend in ${wait}s`) : tr("ابعت الكود تاني", "Resend code")}</button>
      </span>
      {err && <span className="small" role="alert" style={{ color: "var(--bad)", gridColumn: "1 / -1" }}>{err}</span>}
    </div>
  );
}
