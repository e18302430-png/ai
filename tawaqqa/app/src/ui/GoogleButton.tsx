import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { GOOGLE_CLIENT_ID } from "../lib/config";
import { useT } from "./context";
import { trackProblem, trackVisit } from "../lib/track";
import { canNativeGoogle, sha256hex, startNativeGoogle } from "../lib/nativeLogin";

type Gis = {
  accounts: {
    id: {
      initialize: (o: Record<string, unknown>) => void;
      renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
    };
  };
};
declare global {
  interface Window {
    google?: Gis;
  }
}

let loader: Promise<void> | null = null;
function loadGis() {
  return (loader ??= new Promise<void>((resolve, reject) => {
    if (window.google?.accounts?.id) return resolve();
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      loader = null;
      reject(new Error("gis_load_failed"));
    };
    document.head.appendChild(s);
  }));
}


/**
 * «ادخل بجوجل» with Google's own button, served from our domain: the Google window names the
 * platform's address (no third-party project URL), then Supabase verifies Google's ID token.
 */
export function GoogleButton(props: { nonceHash?: string; onCredential?: (cred: string) => void } = {}) {
  return canNativeGoogle() && !props.onCredential ? <NativeGoogleButton /> : <GisButton {...props} />;
}

/** Android app: Google's sign-in opens in Chrome and comes straight back (see lib/nativeLogin). */
function NativeGoogleButton() {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="gis-wrap">
      <button
        type="button"
        className="native-google"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setErr(null);
          try {
            await startNativeGoogle();
          } catch (e) {
            trackProblem("login_google", "signin", `app_open: ${(e as Error).message}`);
            setErr(tr("مقدرناش نفتح جوجل — ادخل بالإيميل تحت.", "Couldn't open Google — use email below."));
          }
          setTimeout(() => setBusy(false), 2500);
        }}
      >
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
        {busy ? tr("بنفتح جوجل…", "Opening Google…") : tr("كمّل بحساب جوجل", "Continue with Google")}
      </button>
      {err && <span className="small" style={{ color: "var(--bad)" }}>{err}</span>}
    </div>
  );
}

/** Google's own button. With onCredential (the Chrome tab the app opened), the token goes back to the app instead. */
function GisButton({ nonceHash, onCredential }: { nonceHash?: string; onCredential?: (cred: string) => void }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const box = useRef<HTMLDivElement>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await loadGis();
        if (!alive || !box.current || !window.google) return;
        const raw = crypto.randomUUID() + crypto.randomUUID();
        const hashed = nonceHash ?? (await sha256hex(raw));
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          nonce: hashed,
          use_fedcm_for_prompt: true,
          callback: async (resp: { credential?: string }) => {
            if (resp.credential && onCredential) return onCredential(resp.credential);
            if (!resp.credential || !supabase) return;
            setBusy(true);
            setErr(null);
            const { error } = await supabase.auth.signInWithIdToken({ provider: "google", token: resp.credential, nonce: raw });
            setBusy(false);
            if (error) trackProblem("login_google", "signin", error.message);
            if (error) setErr(tr("مقدرناش ندخلك بجوجل دلوقتي — جرّب الإيميل.", "Google sign-in failed — try email."));
            // On success, onAuthStateChange in App takes over.
          },
        });
        const width = Math.min(400, Math.max(220, box.current.clientWidth || 320));
        window.google.accounts.id.renderButton(box.current, { theme: "outline", size: "large", shape: "pill", text: "continue_with", logo_alignment: "center", width, locale: lang });
      } catch {
        trackProblem("login_google", "signin", "gis_load_failed");
        if (alive) setErr(tr("زرار جوجل مش قادر يحمّل — ادخل بالإيميل تحت.", "Google button couldn't load — use email below."));
      }
    })();
    return () => {
      alive = false;
    };
  }, [lang]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="gis-wrap">
      <div ref={box} className="gis-btn" aria-busy={busy} />
      {busy && <span className="small muted">{tr("بندخّلك…", "Signing you in…")}</span>}
      {err && <span className="small" style={{ color: "var(--bad)" }}>{err}</span>}
    </div>
  );
}

/**
 * «كمّل باسم أحمد» — Google One Tap on the landing: the student's Google account on this device is offered
 * by itself, one tap and they're in (no typing). Off inside Instagram/TikTok (Google refuses there) and in the
 * Android app (its own Google flow). Shown at most once a day if dismissed (Google's own cool-down too).
 */
export function OneTap() {
  useEffect(() => {
    if (canNativeGoogle() || !supabase) return;
    try { if (Date.now() - Number(localStorage.getItem("tq_onetap") || 0) < 86_400_000) return; } catch { /* private mode */ }
    let alive = true;
    const timer = window.setTimeout(async () => {
      try {
        await loadGis();
        if (!alive || !window.google) return;
        const raw = crypto.randomUUID() + crypto.randomUUID();
        const g = window.google.accounts.id as Gis["accounts"]["id"] & { prompt: (cb?: (n: unknown) => void) => void };
        g.initialize({
          client_id: GOOGLE_CLIENT_ID,
          nonce: await sha256hex(raw),
          use_fedcm_for_prompt: true,
          auto_select: false,
          cancel_on_tap_outside: true,
          context: "signup",
          itp_support: true,
          callback: async (resp: { credential?: string }) => {
            if (!resp.credential || !supabase) return;
            const { error } = await supabase.auth.signInWithIdToken({ provider: "google", token: resp.credential, nonce: raw });
            if (error) trackProblem("login_google", "signin", `one_tap: ${error.message}`);
            else trackVisit("one_tap_login");
          },
        });
        g.prompt();
        try { localStorage.setItem("tq_onetap", String(Date.now())); } catch { /* private mode */ }
      } catch {
        /* no One Tap: the buttons below still work */
      }
    }, 2500);
    return () => { alive = false; clearTimeout(timer); };
  }, []);
  return null;
}
