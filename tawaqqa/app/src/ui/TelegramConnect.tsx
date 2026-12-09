import { useEffect, useState } from "react";
import { telegram, type TgStatus } from "../lib/api";
import { cloud } from "../lib/supabase";

/** «اربط توقّع بتيليجرام» — one tap: the deep link opens the bot with a one-time code, Start links it. */
export function TelegramConnect({ admin, onStatus }: { admin?: boolean; /** Told every time the link status loads (the welcome tour waits for it). */ onStatus?: (st: TgStatus) => void } = {}) {
  const [st, setSt] = useState<TgStatus | null>(null);
  const [link, setLink] = useState<{ url: string; bot: string; code: string; expiresInMin?: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = (fresh = false) => telegram.status(fresh).then(setSt).catch(() => setSt({ configured: false, bot: null, linked: false, unavailable: true }));
  useEffect(() => { if (st) onStatus?.(st); }, [st, onStatus]);
  useEffect(() => {
    if (cloud) load();
  }, []);
  // While the student is in Telegram, poll until the link appears.
  useEffect(() => {
    if (!link || st?.linked) return;
    const id = setInterval(() => load(true), 3000);
    return () => clearInterval(id);
  }, [link, st?.linked]);
  if (!cloud || !st) return null;
  // Bot not switched on yet: students see it's coming; the admin sees how to switch it on.
  if (!st.configured && !st.linked) return (
    <section className="card stack tg-card">
      <div className="row between wrap" style={{ gap: 8 }}>
        <b style={{ fontSize: 17 }}>✈️ مساعد توقّع على تيليجرام</b>
        <span className="tg-pill none">{admin ? "⚠️ مش متفعّل" : "🔜 قريب"}</span>
      </div>
      {admin ? (
        <p className="small" style={{ margin: 0, lineHeight: 1.8 }}>البوت لسه مش شغال، فالطلاب مش هيقدروا يربطوه. فعّله: <b>@BotFather</b> ← <span dir="ltr">/newbot</span> ← انسخ التوكن ← Vercel ← <b dir="ltr">TELEGRAM_BOT_TOKEN</b> ← Redeploy ← شغّل migration <b dir="ltr">0024_telegram.sql</b> في Supabase ← لوحة الإدارة ← «🚀 فعّل البوت».</p>
      ) : (
        <p className="muted small" style={{ margin: 0 }}>قريب جدًا: مدرّسك في جيبك على تيليجرام — اسأل في أي درس، واختبر نفسك، وجاهزيتك كل صباح. مجاني.</p>
      )}
    </section>
  );

  async function connect() {
    setErr(null);
    setBusy(true);
    // Open the tab first (synchronously, inside the tap) so phones don't block it as a popup.
    const tab = window.open("about:blank", "_blank");
    try {
      const c = await telegram.code();
      setLink({ url: c.link, bot: c.bot, code: c.code, expiresInMin: c.expiresInMin });
      // Never navigate THIS page away: it would kill an analysis running in the background.
      // If the browser blocked the new tab, the «افتح تيليجرام» button below opens it on tap.
      if (tab) tab.location.href = c.link;
    } catch {
      tab?.close();
      setErr("محصلش، جرّب تاني كمان شوية.");
    } finally {
      setBusy(false);
    }
  }

  const status = st.linked ? "connected" : link ? "pending" : "none";
  return (
    <section className="card stack tg-card">
      <div className="row between wrap" style={{ gap: 8 }}>
        <b style={{ fontSize: 17 }}>✈️ اربط توقّع بتيليجرام</b>
        <span className={`tg-pill ${status}`}>{{ connected: "✅ متربط", pending: "⏳ دوس Start في تيليجرام", none: "مش متربط" }[status]}</span>
      </div>
      <p className="muted small" style={{ margin: 0 }}>مساعدك الأكاديمي في جيبك: اسأله في أي درس، اطلب شرح أو سؤال، واعرف جاهزيتك — بيرد من موادك إنت، والمحادثة نفسها بتظهر هنا في الموقع. مجاني.</p>
      {st.linked ? (
        <>
          <span className="small">الحساب المربوط: <b dir="ltr">{st.username ? `@${st.username}` : "✓"}</b>{st.optedOut ? " · (موقف الرسايل — ابعت /start في تيليجرام)" : ""}</span>
          <div className="row wrap" style={{ gap: 8 }}>
            {st.bot && <a className="btn primary" href={`https://t.me/${st.bot}`} target="_blank" rel="noreferrer">افتح المحادثة</a>}
            <button className="link-btn muted-link small" onClick={async () => { if (window.confirm("تفصل تيليجرام عن حسابك؟")) { await telegram.unlink(); setLink(null); load(); } }}>افصل الحساب</button>
          </div>
        </>
      ) : link ? (
        <div className="stack" style={{ gap: 8 }}>
          <span className="small">اتفتحلك تيليجرام: دوس <b>Start</b> (أو «ابدأ») تحت، وهتتربط لوحدك. الصفحة دي هتتحدث أول ما يتم.</span>
          <a className="btn primary" href={link.url} target="_blank" rel="noreferrer">ما اتفتحش؟ افتح تيليجرام</a>
          <span className="tiny muted">أو ابعت الكود <b dir="ltr">{link.code}</b> لـ <b dir="ltr">@{link.bot}</b>. صالح {link.expiresInMin ?? 5} دقايق ولمرة واحدة. مش عندك تيليجرام؟ نزّله ببلاش من المتجر.</span>
        </div>
      ) : (
        <button className="btn primary" disabled={busy} onClick={connect}>{busy ? "…" : "افتح تيليجرام واربط"}</button>
      )}
      {err && <div className="error small">{err}</div>}
    </section>
  );
}
