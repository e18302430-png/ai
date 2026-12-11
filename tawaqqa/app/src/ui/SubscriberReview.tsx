import { useEffect, useState } from "react";
import { reviewState, sendReview } from "../lib/api";
import "./reviews.css";

const SNOOZE = "tawaqqa.reviewLater.v1";
const snoozed = () => { try { return Date.now() < Number(localStorage.getItem(SNOOZE) || 0); } catch { return false; } };

/** «⭐ قيّم اشتراكك» — only for students with an approved payment, once. Their words, their consent. */
export function SubscriberReview() {
  const [show, setShow] = useState(false);
  const [sub, setSub] = useState(false);
  const [stars, setStars] = useState(0);
  const [text, setText] = useState("");
  const [pub, setPub] = useState(true);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<null | "published" | "thanks">(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (snoozed()) return;
    reviewState().then((s) => { setShow(s.eligible && !s.done); setSub(!!s.subscriber); }).catch(() => {});
  }, []);
  if (!show) return null;
  if (done) {
    return (
      <section className="rv-card done" role="status">
        <b>{done === "published" ? "🙏 شكرًا! كلامك ظهر دلوقتي في أول صفحة توقّع، وهيساعد طلاب زيك يبدأوا." : "🙏 شكرًا! كلامك وصلنا، وفريق توقّع هيشتغل عليه."}</b>
        <button className="btn ghost" onClick={() => setShow(false)}>تمام</button>
      </section>
    );
  }
  const send = async () => {
    if (!stars || busy) return;
    setBusy(true); setErr(null);
    try {
      const r = await sendReview({ rating: stars, comment: text, public_ok: pub });
      setDone(r.published ? "published" : "thanks");
    } catch {
      setErr("ماتبعتش، جرّب تاني كمان شوية.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="rv-card" aria-label="قيّم اشتراكك">
      <h3>⭐ إيه رأيك في توقّع لحد دلوقتي؟</h3>
      <p className="muted small">{sub ? "إنت من أول المشتركين. " : ""}رأيك الحقيقي، حلو أو وحش، هو اللي بيحسّن توقّع وبيساعد طلاب زيك يقرروا.</p>
      <div className="rv-stars" role="radiogroup" aria-label="التقييم">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={`${n} من 5`} className={n <= stars ? "on" : ""} onClick={() => setStars(n)}>★</button>
        ))}
      </div>
      {stars > 0 && (
        <>
          <textarea className="input" rows={3} maxLength={600} value={text} onChange={(e) => setText(e.target.value)}
            placeholder={stars >= 4 ? "إيه أكتر حاجة فرقت معاك؟ (مثلاً: وفّر عليّ وقت المذاكرة…)" : "إيه اللي ماعجبكش؟ هنصلّحه."} />
          {stars >= 4 && (
            <label className="rv-consent">
              <input type="checkbox" checked={pub} onChange={(e) => setPub(e.target.checked)} />
              <span>موافق كلامي يظهر في صفحة توقّع <b>باسمي الأول بس</b></span>
            </label>
          )}
          {err && <div className="error small">{err}</div>}
          <button className="btn primary block" disabled={busy} onClick={send}>{busy ? "…" : "ابعت رأيي"}</button>
        </>
      )}
      <button className="rv-later" type="button" onClick={() => { try { localStorage.setItem(SNOOZE, String(Date.now() + 3 * 86_400_000)); } catch { /* */ } setShow(false); }}>مش دلوقتي</button>
    </section>
  );
}
