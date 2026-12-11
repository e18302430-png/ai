import { useEffect, useState } from "react";
import { promptInstall, snooze, useInstall, type InstallWay } from "../lib/install";
import { trackVisit } from "../lib/track";

const ShareIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" /><path d="M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8" /></svg>
);
const PlusIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><rect x="3.5" y="3.5" width="17" height="17" rx="4" /><path d="M12 8v8M8 12h8" /></svg>
);
const DotsIcon = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden><circle cx="12" cy="5" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="12" cy="19" r="2" /></svg>
);

/** The two taps, shown where they happen: on iPhone the Share button is at the bottom; on Android ⋮ is at the top. */
function InstallGuide({ way, onClose }: { way: Exclude<InstallWay, "prompt" | null>; onClose: () => void }) {
  const ios = way === "ios";
  // iPhone Chrome keeps Share at the top (next to the address); Safari keeps it at the bottom.
  const iosChrome = ios && /CriOS/i.test(navigator.userAgent);
  const down = ios && !iosChrome;
  return (
    <div className="ins-guide-back" onClick={onClose}>
      <div className={`ins-arrow ${down ? "down" : "up"}`} aria-hidden>{down ? "⬇" : "⬆"}</div>
      <div className="ins-guide" role="dialog" aria-modal="true" aria-label="إزاي تنزّل توقّع" onClick={(e) => e.stopPropagation()}>
        <button className="lp-sheet-x" onClick={onClose} aria-label="قفل">×</button>
        <img src="/brand/logo-96.png" alt="" width="56" height="56" className="ins-logo" />
        <h3>خطوتين وتوقّع يبقى على شاشتك</h3>
        <ol className="ins-steps">
          {ios ? (
            <>
              <li><span className="ins-ico"><ShareIcon /></span><span>{iosChrome ? <>دوس زرار <b>المشاركة</b> فوق جنب العنوان في Chrome</> : <>دوس زرار <b>المشاركة</b> تحت في Safari</>}</span></li>
              <li><span className="ins-ico"><PlusIcon /></span><span>انزل واختار <b>«إضافة إلى الشاشة الرئيسية»</b> ← <b>إضافة</b></span></li>
            </>
          ) : (
            <>
              <li><span className="ins-ico"><DotsIcon /></span><span>دوس <b>⋮</b> فوق في المتصفح</span></li>
              <li><span className="ins-ico"><PlusIcon /></span><span>اختار <b>«تثبيت التطبيق»</b> أو <b>«إضافة للشاشة الرئيسية»</b></span></li>
            </>
          )}
        </ol>
        <p className="small muted">هتلاقي أيقونة توقّع جنب تطبيقاتك — بتفتح على طول من غير متصفح.</p>
        <button className="btn primary block" onClick={onClose}>تمام، فهمت</button>
      </div>
    </div>
  );
}

/**
 * «📲 نزّل توقّع على موبايلك». variant="card" on Home (after the student has seen value),
 * variant="pill" in the landing header. Hidden once installed, inside apps, or snoozed.
 */
export function InstallApp({ variant = "card" }: { variant?: "card" | "pill" }) {
  const { way, hidden } = useInstall();
  const [guide, setGuide] = useState(false);
  const [done, setDone] = useState(false);
  useEffect(() => { if (way && !hidden && variant === "card") trackVisit("pwa_card"); }, [way, hidden, variant]);
  if (!way || done || (hidden && variant === "card")) return null;

  const go = async () => {
    trackVisit("pwa_tap");
    if (way === "prompt") {
      if (await promptInstall()) setDone(true);
      return;
    }
    setGuide(true);
  };

  if (variant === "pill") {
    return (
      <>
        <button className="ins-pill" onClick={go} aria-label="نزّل التطبيق">📲 <span>نزّل التطبيق</span></button>
        {guide && way !== "prompt" && <InstallGuide way={way} onClose={() => setGuide(false)} />}
      </>
    );
  }
  return (
    <section className="ins-card" aria-label="نزّل توقّع على موبايلك">
      <div className="ins-phone" aria-hidden>
        <img src="/brand/logo-96.png" alt="" width="40" height="40" />
      </div>
      <div className="ins-copy">
        <b>📲 خلّي توقّع على شاشة موبايلك</b>
        <span className="small muted">يفتح بلمسة زي أي تطبيق · من غير متجر · مش بياخد مساحة · بيتحدّث لوحده</span>
        <div className="row" style={{ gap: 8, marginTop: 8 }}>
          <button className="btn primary" onClick={go}>{way === "prompt" ? "نزّله في ثانيتين" : "وريني إزاي"}</button>
          <button className="btn" onClick={() => { trackVisit("pwa_snooze"); snooze(); }}>مش دلوقتي</button>
        </div>
      </div>
      {guide && way !== "prompt" && <InstallGuide way={way} onClose={() => setGuide(false)} />}
    </section>
  );
}
