import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { GOOGLE_CLIENT_ID } from "../lib/config";
import { useT } from "./context";
import { trackProblem } from "../lib/track";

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

async function sha256hex(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * «ادخل بجوجل» with Google's own button, served from our domain: the Google window names the
 * platform's address (no third-party project URL), then Supabase verifies Google's ID token.
 */
export function GoogleButton() {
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
        const hashed = await sha256hex(raw);
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          nonce: hashed,
          use_fedcm_for_prompt: true,
          callback: async (resp: { credential?: string }) => {
            if (!resp.credential || !supabase) return;
            setBusy(true);
            setErr(null);
            const { error } = await supabase.auth.signInWithIdToken({ provider: "google", token: resp.credential, nonce: raw });
            setBusy(false);
            if (error) trackProblem("login_google", "signin", error.message);
            if (error) setErr(tr(`مقدرناش ندخلك بجوجل دلوقتي — جرّب الإيميل. (${error.message})`, `Google sign-in failed — try email. (${error.message})`));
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
