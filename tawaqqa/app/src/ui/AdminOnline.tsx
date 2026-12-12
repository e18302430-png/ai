import { useEffect, useState } from "react";
import { adminErrorText } from "../lib/adminText";
import { adminApi, type AdminOnline } from "../lib/api";
import { StudentDrawer } from "../screens/AdminStudents";
import { DEVICE, PAGE } from "./AdminInsights";
import { decodePlace, placeLabel } from "../lib/studentProfile";
import "./admin-online.css";

const mins = (iso: string) => Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
const since = (iso: string) => { const m = mins(iso); return m < 60 ? `${m} د` : `${Math.floor(m / 60)} س ${m % 60} د`; };
const ICON: Record<string, string> = { mobile: "📱", desktop: "💻", app: "🤖" };

/** «🟢 مين أونلاين دلوقتي» — live list, refreshed every 20 s while the admin is looking. */
export function AdminOnlineCard() {
  const [d, setD] = useState<AdminOnline | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => {
    let live = true;
    const load = () => { if (document.visibilityState === "visible") adminApi.online().then((x) => { if (live) { setD(x); setErr(null); } }).catch((e) => live && setErr(adminErrorText(e))); };
    load();
    const t = setInterval(load, 20_000);
    return () => { live = false; clearInterval(t); };
  }, []);

  const rows = d?.rows ?? [];
  const shown = all ? rows : rows.slice(0, 12);
  return (
    <section className="ah-card ao">
      <div className="ao-head">
        <h3><span className="ao-dot" aria-hidden /> مين أونلاين دلوقتي</h3>
        <small className="muted">بيتحدّث لوحده كل 20 ثانية</small>
      </div>
      {err && <p className="error small">{err}</p>}
      {d && !d.ready && <p className="ai-setup">⚙️ عشان تشوف مين أونلاين: شغّل ملف <b>0030_presence.sql</b> في Supabase ← SQL Editor (مرة واحدة).</p>}
      {!d ? (err ? null : <p className="muted small">بنحمّل…</p>) : d.ready && (
        <>
          <div className="ai-tiles">
            <div className="ai-tile live"><b>{d.now.total}</b><small>🟢 فاتحين دلوقتي</small></div>
            <div className="ai-tile"><b>{d.now.students}</b><small>🎓 منهم طلاب عندهم حساب</small></div>
            <div className="ai-tile"><b>{d.now.guests}</b><small>👀 زوار لسه ماعملوش حساب</small></div>
            <div className="ai-tile"><b>{d.last15}</b><small>⏱️ آخر 15 دقيقة · {d.today} النهارده</small></div>
          </div>
          {rows.length === 0 ? <p className="ah-clear">😴 مفيش حد فاتح المنصة دلوقتي.</p> : (
            <ul className="ao-list">
              {shown.map((r) => {
                const who = r.user_id ? (r.name || "طالب من غير اسم") : "👀 زائر";
                const body = (
                  <>
                    <span className="ao-who">
                      <b>{who}</b>
                      <small>
                        {r.user_id ? placeLabel(decodePlace(r.track), "ar") || [r.level === "university" ? "جامعة" : r.level ? "ثانوي" : ""].filter(Boolean).join("") || "—" : "لسه ماعملش حساب — بيتفرج"}
                        {r.plan === "paid" && <em className="ao-paid">⭐ مشترك</em>}
                      </small>
                    </span>
                    <span className="ao-where">
                      {r.analysing ? <em className="ao-busy">🔮 بيحلل دلوقتي</em> : <span>{PAGE[r.path] ?? (r.path || "—")}</span>}
                      <small title={DEVICE[r.device] ?? r.device}>{ICON[r.device] ?? "🌐"} فاتح من {since(r.since)}</small>
                    </span>
                  </>
                );
                return (
                  <li key={r.user_id ?? r.visitor}>
                    {r.user_id ? <button type="button" onClick={() => setOpen(r.user_id)} aria-label={`افتح ${who}`}>{body}<i>←</i></button> : <div>{body}</div>}
                  </li>
                );
              })}
            </ul>
          )}
          {rows.length > 12 && <button type="button" className="ao-more" onClick={() => setAll((x) => !x)}>{all ? "اعرض أقل" : `اعرض الكل (${rows.length})`}</button>}
        </>
      )}
      {open && <StudentDrawer id={open} onClose={() => setOpen(null)} onChanged={() => {}} />}
    </section>
  );
}
