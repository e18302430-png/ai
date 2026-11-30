import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { useT } from "../ui/context";

// The admin screens are a separate chunk, downloaded only after 2-step verification passes.
const Admin = lazy(() => import("./Admin").then((m) => ({ default: m.Admin })));

const IDLE_MS = 15 * 60 * 1000;

/**
 * Lock in front of the admin panel. Layers, outermost first:
 *  1. secret address (VITE_ADMIN_PATH) with no link anywhere in the platform;
 *  2. admin role on the account (checked by App before this renders);
 *  3. 2-step verification with an authenticator app (TOTP) — the database's is_admin()
 *     only says yes for a session that passed it (aal2), so even a stolen email can't act;
 *  4. auto-lock after 15 minutes without activity.
 */
export function AdminGate({ onExit }: { onExit: () => void }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const [state, setState] = useState<"checking" | "enroll" | "challenge" | "ready" | "error">("checking");
  const [factorId, setFactorId] = useState("");
  const [qr, setQr] = useState("");
  const [secret, setSecret] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const last = useRef(Date.now());

  // Keep the admin page out of search engines.
  useEffect(() => {
    const m = document.createElement("meta");
    m.name = "robots";
    m.content = "noindex, nofollow";
    document.head.appendChild(m);
    return () => m.remove();
  }, []);

  useEffect(() => {
    (async () => {
      if (!supabase) return setState("error");
      const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      if (aal?.currentLevel === "aal2") return setState("ready");
      const { data: f, error } = await supabase.auth.mfa.listFactors();
      if (error) return setState("error");
      const verified = f.totp.filter((x) => x.status === "verified");
      if (verified.length) {
        setFactorId(verified[0].id);
        return setState("challenge");
      }
      // First time: clear half-finished setups, then show a fresh QR code.
      for (const x of f.all.filter((x) => x.status === "unverified")) await supabase.auth.mfa.unenroll({ factorId: x.id });
      const { data: e, error: ee } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `Tawaqqa admin ${new Date().toISOString().slice(0, 10)}` });
      if (ee || !e) return setState("error");
      setFactorId(e.id);
      setQr(e.totp.qr_code);
      setSecret(e.totp.secret);
      setState("enroll");
    })().catch(() => setState("error"));
  }, []);

  // Auto-lock when idle.
  useEffect(() => {
    if (state !== "ready") return;
    const bump = () => (last.current = Date.now());
    const evs = ["pointerdown", "keydown", "scroll"] as const;
    evs.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    const id = setInterval(() => Date.now() - last.current > IDLE_MS && onExit(), 30_000);
    return () => {
      evs.forEach((e) => window.removeEventListener(e, bump));
      clearInterval(id);
    };
  }, [state, onExit]);

  async function verify() {
    if (!supabase || code.length !== 6) return;
    setBusy(true);
    setErr(null);
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
    setBusy(false);
    if (error) {
      setCode("");
      return setErr(tr("الكود غلط أو انتهى. افتح تطبيق المصادقة واكتب الكود الحالي.", "Wrong or expired code. Enter the current code from your authenticator app."));
    }
    setState("ready");
  }

  if (state === "ready")
    return (
      <Suspense fallback={<main className="screen"><p className="muted">…</p></main>}>
        <div className="admin-lockbar">
          <span className="tiny">🔒 {tr("جلسة إدارة محمية · بتتقفل لوحدها بعد 15 دقيقة من غير استخدام", "Protected admin session · locks after 15 idle minutes")}</span>
          <button className="link-btn" onClick={onExit}>{tr("اقفل وارجع", "Lock & exit")}</button>
        </div>
        <Admin />
      </Suspense>
    );

  return (
    <main className="screen stack-lg" style={{ maxWidth: 460 }}>
      <section className="card stack" style={{ textAlign: "center" }}>
        <span style={{ fontSize: 40 }} aria-hidden>🔐</span>
        {state === "checking" && <p className="muted">{tr("بنتأكد من هويتك…", "Verifying…")}</p>}
        {state === "error" && (
          <>
            <b>{tr("مقدرناش نفتح التحقق بخطوتين", "Couldn't start 2-step verification")}</b>
            <p className="muted small">{tr("اتأكد إن MFA (TOTP) مفعّل في Supabase ← Authentication ← Multi-Factor، وجرّب تاني.", "Make sure TOTP MFA is enabled in Supabase → Authentication → Multi-Factor.")}</p>
            <button className="btn" onClick={onExit}>{tr("رجوع", "Back")}</button>
          </>
        )}
        {state === "enroll" && (
          <>
            <b>{tr("فعّل التحقق بخطوتين (مرة واحدة)", "Set up 2-step verification (once)")}</b>
            <ol className="small" style={{ textAlign: "start", margin: 0, paddingInlineStart: 20, display: "grid", gap: 4 }}>
              <li>{tr("نزّل تطبيق Google Authenticator أو Microsoft Authenticator على موبايلك.", "Install Google or Microsoft Authenticator.")}</li>
              <li>{tr("في التطبيق دوس + ← امسح الكود ده.", "In the app tap + → scan this code.")}</li>
              <li>{tr("اكتب الـ 6 أرقام اللي ظهروا في التطبيق.", "Enter the 6 digits it shows.")}</li>
            </ol>
            {qr && <img src={qr} alt={tr("كود QR للتحقق بخطوتين", "2-step verification QR code")} width={200} height={200} style={{ justifySelf: "center", background: "#fff", borderRadius: 12, padding: 8 }} />}
            <details className="small">
              <summary>{tr("مش قادر تمسح؟ اكتب المفتاح بإيدك", "Can't scan? Enter the key manually")}</summary>
              <code dir="ltr" style={{ overflowWrap: "anywhere", userSelect: "all" }}>{secret}</code>
            </details>
          </>
        )}
        {state === "challenge" && (
          <>
            <b>{tr("اكتب كود التحقق", "Enter your verification code")}</b>
            <p className="muted small">{tr("افتح تطبيق المصادقة على موبايلك واكتب الـ 6 أرقام الحالية.", "Open your authenticator app and enter the current 6 digits.")}</p>
          </>
        )}
        {(state === "enroll" || state === "challenge") && (
          <>
            <input
              className="input"
              inputMode="numeric"
              autoComplete="one-time-code"
              dir="ltr"
              maxLength={6}
              value={code}
              aria-label={tr("كود التحقق", "Verification code")}
              style={{ textAlign: "center", fontSize: 26, letterSpacing: 8 }}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, "").slice(0, 6);
                setCode(v);
              }}
              onKeyDown={(e) => e.key === "Enter" && verify()}
            />
            {err && <div className="error small">{err}</div>}
            <button className="btn primary" disabled={busy || code.length !== 6} onClick={verify}>{busy ? "…" : tr("تأكيد", "Verify")}</button>
            <button className="link-btn" onClick={onExit}>{tr("إلغاء", "Cancel")}</button>
          </>
        )}
      </section>
    </main>
  );
}
