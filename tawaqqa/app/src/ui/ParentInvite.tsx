import { useState } from "react";
import { parentLinkToken } from "../lib/api";
import { waShare } from "../lib/config";
import { cloud } from "../lib/supabase";
import "./parent-invite.css";

/**
 * «👨‍👩‍👦 خلّي أهلك يشوفوا مذاكرتك»: the student sends a private live-report link; the parent sees the real week
 * and can subscribe for them from the same page. The parent is the one with the money, so this is the main pay path.
 */
export function ParentInvite({ compact, where }: { compact?: boolean; where?: string }) {
  const [busy, setBusy] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [err, setErr] = useState(false);
  if (!cloud) return null;
  const text = (u: string) => `ماما/بابا 💜\nده تقرير مذاكرتي على «توقّع»: اللي ذاكرته الأسبوع ده، وأهم الدروس المتوقعة في امتحاناتي 👇\n${u}\n\nولو حابين تشتركولي، تقدروا تدفعوا من نفس الصفحة (وفيه ضمان استرجاع ٧ أيام).`;
  async function get(): Promise<string | null> {
    if (url) return url;
    setBusy(true);
    setErr(false);
    try {
      const u = `${location.origin}/p/${await parentLinkToken()}`;
      setUrl(u);
      return u;
    } catch {
      setErr(true);
      return null;
    } finally {
      setBusy(false);
    }
  }
  async function share() {
    const u = await get();
    if (!u) return;
    if (navigator.share) {
      try { await navigator.share({ title: "تقرير مذاكرتي", text: text(u) }); return; } catch { /* closed the sheet → show the buttons */ }
    }
  }
  return (
    <section className={`pinv ${compact ? "compact" : ""}`} data-where={where}>
      <div className="pinv-top">
        <span className="pinv-ico" aria-hidden>👨‍👩‍👦</span>
        <div>
          <b>خلّي بابا/ماما يشوفوا مذاكرتك… ويدفعولك</b>
          {!compact && <small>بتبعتلهم لينك خاص فيه اللي ذاكرته فعلًا الأسبوع ده، ويقدروا يشتركولك منه بفودافون كاش في دقيقة.</small>}
        </div>
      </div>
      <button type="button" className="btn primary block" disabled={busy} onClick={share}>{busy ? "بنجهّز اللينك…" : "📤 ابعتلهم تقريري"}</button>
      {err && <small className="error">مقدرناش نجهّز اللينك. جرّب تاني.</small>}
      {url && (
        <div className="pinv-share">
          <a className="btn" href={waShare(text(url))} target="_blank" rel="noreferrer">واتساب</a>
          <a className="btn" href={`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text("").trim())}`} target="_blank" rel="noreferrer">تيليجرام</a>
          <button type="button" className="btn" onClick={() => { void navigator.clipboard?.writeText(text(url)); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>{copied ? "اتنسخ ✓" : "انسخ"}</button>
        </div>
      )}
    </section>
  );
}
