import { useState } from "react";
import { backToAppUrl } from "../lib/nativeLogin";
import { GoogleButton } from "./GoogleButton";

/**
 * Opened in Chrome by the Android app (?app_login=…): Google's button signs in here, where Google
 * allows it, and the token goes straight back to the app. Nothing is signed in on this tab.
 */
export function AppLoginBridge({ nonce }: { nonce: string }) {
  const [back, setBack] = useState<string | null>(null);
  const done = (cred: string) => {
    const url = backToAppUrl(cred);
    setBack(url);
    location.href = url; // Chrome may ask for a tap — the button below covers that.
  };
  return (
    <main className="app-bridge" dir="rtl">
      <div className="app-bridge-card">
        <div className="app-bridge-logo">🔮</div>
        <h1>{back ? "تمام ✅" : "ادخل توقّع بحساب جوجل"}</h1>
        <p className="muted">{back ? "دوس تحت عشان ترجع للتطبيق وتكمّل." : "اختار حسابك، وهترجع للتطبيق لوحدك."}</p>
        {back ? <a className="btn primary app-bridge-back" href={back}>↩️ ارجع لتطبيق توقّع</a> : <GoogleButton nonceHash={nonce} onCredential={done} />}
      </div>
    </main>
  );
}
