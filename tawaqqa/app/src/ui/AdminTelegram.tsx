import { useEffect, useState } from "react";
import { adminErrorText } from "../lib/adminText";
import { adminApi, type AdminTgRow } from "../lib/api";
import { StudentDrawer } from "../screens/AdminStudents";
import { decodePlace, placeLabel } from "../lib/studentProfile";

const when = (iso: string | null) => {
  if (!iso) return "—";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (m < 60) return `من ${Math.max(1, m)} د`;
  if (m < 1440) return `من ${Math.round(m / 60)} س`;
  return new Date(iso).toLocaleDateString("ar-EG", { day: "numeric", month: "short" });
};

/** «📲 المربوطين بتيليجرام»: every student who linked the bot — name, batch, @username, since when, last message. */
export function AdminTelegramCard() {
  const [rows, setRows] = useState<AdminTgRow[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  // Refreshes on its own (like the «مربوطين» number on top), so a student who links now shows up without a reload.
  const load = () => adminApi.telegramLinks().then((d) => { if (Array.isArray(d?.rows)) { setRows(d.rows); setErr(null); } else setErr("الرد مش متوقع — حدّث الصفحة"); }).catch((e) => setErr(adminErrorText(e)));
  useEffect(() => {
    void load();
    const id = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 30_000);
    return () => clearInterval(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const active = rows?.filter((r) => !r.stopped_at) ?? [];
  const stopped = (rows?.length ?? 0) - active.length;
  const needle = q.trim().toLowerCase();
  const list = (rows ?? []).filter((r) => !needle || [r.name, r.email, r.username].some((x) => x?.toLowerCase().includes(needle)));
  const shown = all || needle ? list : list.slice(0, 15);
  return (
    <section className="ah-card">
      <h3 style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>📲 المربوطين بتيليجرام <button className="link-btn small" onClick={() => void load()}>🔄 تحديث</button></h3>
      {err && <p className="error small">{err}</p>}
      {!rows ? (err ? null : <p className="muted small">بنحمّل…</p>) : (
        <>
          <div className="ai-tiles">
            <div className="ai-tile live"><b>{active.length}</b><small>✅ مربوطين وشغالين</small></div>
            <div className="ai-tile"><b>{active.filter((r) => r.last_at && Date.now() - new Date(r.last_at).getTime() < 7 * 86_400_000).length}</b><small>💬 كلّموا البوت الأسبوع ده</small></div>
            <div className="ai-tile"><b>{stopped}</b><small>🔕 وقّفوا الرسايل</small></div>
          </div>
          {rows.length > 5 && <input className="input" style={{ marginTop: 10 }} placeholder="دوّر بالاسم أو الإيميل أو @يوزر…" value={q} onChange={(e) => setQ(e.target.value)} />}
          {!rows.length ? <p className="muted small">لسه محدش ربط تيليجرام.</p> : (
            <div style={{ overflowX: "auto", marginTop: 10 }}>
              <table className="table" style={{ width: "100%", fontSize: 13 }}>
                <thead><tr><th>الطالب</th><th>الدفعة</th><th>تيليجرام</th><th>ربط</th><th>آخر رسالة</th></tr></thead>
                <tbody>
                  {shown.map((r) => (
                    <tr key={r.user_id} onClick={() => setOpen(r.user_id)} style={{ cursor: "pointer", opacity: r.stopped_at ? 0.55 : 1 }}>
                      <td><b>{r.name || r.email || "—"}</b>{r.paid && " 💎"}{r.stopped_at && " 🔕"}</td>
                      <td className="muted">{placeLabel(decodePlace(r.track), "ar") || "—"}</td>
                      <td dir="ltr">{r.username ? <a href={`https://t.me/${r.username}`} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>@{r.username}</a> : "—"}</td>
                      <td className="muted">{when(r.linked_at)}</td>
                      <td className="muted">{when(r.last_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {!all && !needle && list.length > 15 && <button className="link-btn" onClick={() => setAll(true)}>اعرض الكل ({list.length})</button>}
          <small className="muted">💎 مشترك · 🔕 وقّف الرسايل · دوس على أي طالب تشوف ملفه</small>
        </>
      )}
      {open && <StudentDrawer id={open} onClose={() => setOpen(null)} onChanged={() => {}} />}
    </section>
  );
}
