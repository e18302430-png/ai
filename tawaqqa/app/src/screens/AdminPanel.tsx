import { Suspense, useEffect } from "react";
import { lazyRetry } from "../lib/lazy";

// Admin screens are a separate chunk: students never download them.
const Admin = lazyRetry(() => import("./Admin").then((m) => ({ default: m.Admin })), { admin: true });

/**
 * The admin panel, shown only to the account whose role is "admin" (signed in with its normal
 * Google/email login). The database refuses every admin action from any other account.
 */
export function AdminPanel(props: { name?: string; onStudent?: () => void; onSignOut?: () => void }) {
  // Keep it out of search engines.
  useEffect(() => {
    const m = document.createElement("meta");
    m.name = "robots";
    m.content = "noindex, nofollow";
    document.head.appendChild(m);
    const title = document.title;
    document.title = "🎛️ إدارة توقّع";
    return () => { m.remove(); document.title = title; };
  }, []);
  return (
    <Suspense fallback={<main className="screen"><p className="muted">…</p></main>}>
      <Admin {...props} />
    </Suspense>
  );
}
