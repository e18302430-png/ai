import { useEffect, useState } from "react";
import { health } from "../lib/api";
import { cloud, myReferrals, type Referrals } from "../lib/supabase";
import "./invite.css";

/** «🎁 هات 3 من دفعتك والترم ببلاش» — the student's invite link, a WhatsApp share and live progress. */
export function InviteFriends({ compact }: { compact?: boolean }) {
  const [r, setR] = useState<Referrals | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!cloud) return;
    let alive = true;
    void health().then((h) => (Number(h?.schema) >= 28 ? myReferrals() : null)).then((x) => alive && setR(x)).catch(() => {});
    return () => { alive = false; };
  }, []);
  if (!r) return null;
  const link = `${location.origin}/?ref=${r.code}`;
  const msg = `بذاكر على «توقّع»: بيرتّبلك الدروس حسب تكرارها في الامتحانات اللي فاتت وتذاكر إيه الأول، ومدرّس يشرحلك أي درس. ادخل من اللينك ده وجرّبه ببلاش 👇\n${link}`;
  const done = Math.min(r.active, r.goal);
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* no clipboard */ }
  };
  const share = async () => {
    if (navigator.share) { try { await navigator.share({ text: msg }); return; } catch { /* cancelled */ } }
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
  };
  return (
    <section className={`card inv-card${compact ? " compact" : ""}`} aria-label="ادعي صحابك">
      <div className="inv-head">
        <span className="inv-gift" aria-hidden>🎁</span>
        <div>
          <b>{r.rewarded ? "مبروك! الترم كله بقى ببلاش ليك 🎉" : `هات ${r.goal} من دفعتك والترم ببلاش`}</b>
          <small>{r.rewarded ? "شكرًا إنك جبت صحابك. كل حاجة مفتوحة لحد آخر الترم." : `لما ${r.goal} من صحابك يدخلوا من لينكك ويجرّبوا توقّع، الترم كله يتفتحلك مجانًا.`}</small>
        </div>
      </div>
      {!r.rewarded && (
        <>
          <div className="inv-dots" role="img" aria-label={`${done} من ${r.goal}`}>
            {Array.from({ length: r.goal }, (_, i) => <span key={i} className={i < done ? "on" : ""}>{i < done ? "✓" : i + 1}</span>)}
            <em>{done} من {r.goal}{r.joined > r.active ? ` · ${r.joined - r.active} سجّل ولسه ماجرّبش` : ""}</em>
          </div>
          <div className="inv-actions">
            <button type="button" className="btn primary" onClick={share}>ابعت لصحابك على واتساب</button>
            <button type="button" className="btn ghost" onClick={copy} dir="ltr">{copied ? "✓ اتنسخ" : "انسخ اللينك"}</button>
          </div>
        </>
      )}
    </section>
  );
}
