import { useCallback, useEffect, useState } from "react";
import { adminErrorText } from "../lib/adminText";
import { adminRoom, ApiError, roomReady, type AdminRoomPost, type AdminRoomReply } from "../lib/api";
import { decodePlace, placeLabel } from "../lib/studentProfile";
import { StudentDrawer } from "./AdminStudents";
import { AdminRoomCard } from "../ui/AdminRoom";

/** Room key → readable batch: «طب بشري — جامعة المنصورة · الفرقة 2», «الصف الثالث — علمي علوم», «🌍 كل الطلاب». */
export function roomLabel(key: string) {
  if (key === "all") return "🌍 كل الطلاب";
  const p = key.split("|");
  const place = p[0] === "uni" ? decodePlace(`uni||${p[1]}|${p[2]}|${p[3]}`) : decodePlace(key);
  return (p[0] === "uni" ? "🎓 " : "🏫 ") + (placeLabel(place, "ar") || key);
}
const ago = (iso: string | null) => {
  if (!iso) return "—";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (m < 60) return `من ${Math.max(1, m)} د`;
  if (m < 1440) return `من ${Math.round(m / 60)} س`;
  return `من ${Math.round(m / 1440)} يوم`;
};

/**
 * «💬 أوضة الدفعة» in the admin panel: every batch room with its numbers, every question and reply (hidden ones
 * too), the real author behind each nickname, hide/show, and posting or answering as «🤖 توقّع».
 */
export function AdminRoomPanel() {
  const [ready, setReady] = useState<boolean | null>(null);
  const [data, setData] = useState<Awaited<ReturnType<typeof adminRoom.overview>> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [room, setRoom] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const load = useCallback(() => adminRoom.overview().then((d) => { setData(d); setErr(null); }).catch((e) => setErr(e instanceof ApiError && e.code === "room_not_ready" ? "not_ready" : adminErrorText(e))), []);
  useEffect(() => { void roomReady().then(setReady); }, []);
  useEffect(() => { if (ready) void load(); }, [ready, load]);

  if (ready === false || err === "not_ready") return <AdminRoomCard />; // explains which SQL file to run
  if (room) return <RoomView room={room} onBack={() => { setRoom(null); void load(); }} />;
  const t = data?.totals;
  const needle = q.trim();
  const rows = (data?.rooms ?? []).filter((r) => !needle || roomLabel(r.room).includes(needle));
  return (
    <div className="stack-lg">
      <AdminRoomCard />
      <section className="ah-card">
        <h3 style={{ display: "flex", justifyContent: "space-between" }}>💬 أوضة الدفعة — الصورة كاملة <button className="link-btn small" onClick={() => void load()}>🔄 تحديث</button></h3>
        {err && <p className="error small">{err}</p>}
        {!data ? (err ? <button className="btn ghost" onClick={() => void load()}>جرّب تاني ↻</button> : <p className="muted small">بنحمّل…</p>) : (
          <>
            <div className="ai-tiles">
              <div className="ai-tile live"><b>{t!.week}</b><small>❓ سؤال الأسبوع ده</small></div>
              <div className="ai-tile"><b>{t!.replies_week}</b><small>💬 رد الأسبوع ده</small></div>
              <div className="ai-tile"><b>{t!.people_week}</b><small>👥 طالب سأل الأسبوع ده</small></div>
              <div className="ai-tile"><b>{t!.open}</b><small>🙋 مستني رد</small></div>
              <div className="ai-tile"><b>{t!.hidden}</b><small>🚩 مخفي</small></div>
              <div className="ai-tile"><b>{t!.rooms}</b><small>🏠 أوضة فيها نشاط</small></div>
            </div>
            <p className="muted small">الطلاب شايفين بعض بأسماء حيوانات بس. إنت بس اللي تقدر تعرف مين كتب إيه (للمتابعة والأمان).</p>
            {data.rooms.length > 6 && <input className="input" placeholder="دوّر على كلية أو جامعة أو شعبة…" value={q} onChange={(e) => setQ(e.target.value)} />}
            <div style={{ overflowX: "auto", marginTop: 10 }}>
              <table className="table" style={{ width: "100%", fontSize: 13 }}>
                <thead><tr><th>الأوضة</th><th>طلاب</th><th>أسئلة (الأسبوع)</th><th>ردود</th><th>مستني رد</th><th>اتحلّت</th><th>آخر نشاط</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.room} onClick={() => setRoom(r.room)} style={{ cursor: "pointer" }}>
                      <td><b>{roomLabel(r.room)}</b>{r.hidden > 0 && <span title="فيه رسايل مخفية"> 🚩{r.hidden}</span>}</td>
                      <td>{r.members}</td>
                      <td>{r.posts} <small className="muted">({r.week})</small></td>
                      <td>{r.replies}</td>
                      <td>{r.open ? <b style={{ color: "#e5484d" }}>{r.open}</b> : 0}</td>
                      <td>{r.solved}</td>
                      <td className="muted">{ago(r.last_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <small className="muted">دوس على أي أوضة تشوف كل اللي فيها، وتقدر تنزّل سؤال أو إعلان باسم «🤖 توقّع».</small>
          </>
        )}
      </section>
    </div>
  );
}

function RoomView({ room, onBack }: { room: string; onBack: () => void }) {
  const [filter, setFilter] = useState<"all" | "open" | "hidden" | "solved">("all");
  const [posts, setPosts] = useState<AdminRoomPost[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [who, setWho] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const load = useCallback(() => adminRoom.posts(room, filter).then((d) => setPosts(d.posts)).catch((e) => setNote(adminErrorText(e))), [room, filter]);
  useEffect(() => { setPosts(null); void load(); }, [load]);
  const toggle = async (p: AdminRoomPost) => { await adminRoom.hide(p.id, !p.hidden).catch(() => null); void load(); };
  const send = async () => {
    if (draft.trim().length < 3) return;
    setBusy(true);
    try { await adminRoom.post(room, draft.trim()); setDraft(""); setNote("✅ اتنشر في الأوضة باسم «🤖 توقّع»"); void load(); }
    catch (e) { setNote(adminErrorText(e)); } finally { setBusy(false); }
  };
  if (open) return <ThreadView id={open} onBack={() => { setOpen(null); void load(); }} onWho={setWho} who={who} />;
  return (
    <div className="stack-lg">
      <button className="link-btn" onClick={onBack}>→ كل الأوض</button>
      <section className="ah-card">
        <h3>{roomLabel(room)}</h3>
        <div className="rm-compose" data-open="true">
          <textarea dir="auto" rows={2} maxLength={4000} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="انزل سؤال نقاش أو إعلان للدفعة دي باسم «🤖 توقّع»…" />
          <div className="rm-compose-row"><span className="rm-hint">هيظهر للطلاب من «🤖 توقّع»</span><button className="btn primary" disabled={busy || draft.trim().length < 3} onClick={send}>{busy ? "…" : "انشر"}</button></div>
        </div>
        {note && <p className="muted small">{note}</p>}
        <div className="rm-sort" style={{ marginTop: 10 }}>
          {([["all", "الكل"], ["open", "🙋 مستني رد"], ["solved", "✅ اتحلّت"], ["hidden", "🚩 مخفي"]] as const).map(([k, l]) => (
            <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{l}</button>
          ))}
        </div>
        {!posts ? <p className="muted small">بنحمّل…</p> : !posts.length ? <p className="muted small">مفيش حاجة هنا.</p> : (
          <ul className="stack" style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {posts.map((p) => (
              <li key={p.id} className="card" style={{ padding: 10, opacity: p.hidden ? 0.6 : 1 }}>
                <small className="muted">
                  {p.emoji} {p.alias}{p.real && <> · 👤 <button className="link-btn small" onClick={() => setWho(p.user_id)}>{p.real}</button></>} · {ago(p.created_at)}
                  {p.subject && ` · ${p.subject}`}{p.topic && ` · ${p.topic}`}{p.hidden && " · 🚩 مخفي"}{p.reports > 0 && ` · ${p.reports} بلاغ`}
                </small>
                <p dir="auto" style={{ margin: "6px 0", whiteSpace: "pre-wrap" }}>{p.body.length > 400 ? p.body.slice(0, 400) + "…" : p.body}</p>
                <div className="row wrap" style={{ gap: 8, alignItems: "center" }}>
                  <small>💬 {p.replies} · 👍 {p.votes}{p.solved && " · ✅ اتحلّت"}</small>
                  <button className="btn sm" onClick={() => setOpen(p.id)}>افتح الردود</button>
                  <button className="btn ghost sm" onClick={() => toggle(p)}>{p.hidden ? "↩️ أظهرها" : "🙈 اخفيها"}</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
      {who && <StudentDrawer id={who} onClose={() => setWho(null)} onChanged={() => {}} />}
    </div>
  );
}

function ThreadView({ id, onBack, onWho, who }: { id: string; onBack: () => void; onWho: (id: string | null) => void; who: string | null }) {
  const [t, setT] = useState<Awaited<ReturnType<typeof adminRoom.thread>> | null>(null);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => adminRoom.thread(id).then(setT).catch(() => null), [id]);
  useEffect(() => { void load(); }, [load]);
  const toggle = async (x: { id: string; hidden: boolean }) => { await adminRoom.hide(x.id, !x.hidden).catch(() => null); void load(); };
  const send = async () => {
    if (!reply.trim()) return;
    setBusy(true);
    try { await adminRoom.reply(id, reply.trim()); setReply(""); void load(); } finally { setBusy(false); }
  };
  if (!t) return <p className="muted small">بنحمّل…</p>;
  const p = t.post;
  const Who = ({ x }: { x: { emoji: string; alias: string; real: string | null; user_id: string | null } }) => (
    <>{x.emoji} {x.alias}{x.real && <> · 👤 <button className="link-btn small" onClick={() => onWho(x.user_id)}>{x.real}</button></>}</>
  );
  return (
    <div className="stack-lg">
      <button className="link-btn" onClick={onBack}>→ رجوع للأوضة</button>
      <section className="ah-card">
        <small className="muted"><Who x={p} /> · {ago(p.created_at)}{p.subject && ` · ${p.subject}`}{p.hidden && " · 🚩 مخفي"}</small>
        <p dir="auto" style={{ whiteSpace: "pre-wrap" }}>{p.body}</p>
        <button className="btn ghost sm" onClick={() => toggle(p)}>{p.hidden ? "↩️ أظهر السؤال" : "🙈 اخفي السؤال"}</button>
        <ul className="stack" style={{ listStyle: "none", padding: 0, marginTop: 12 }}>
          {t.replies.map((r: AdminRoomReply) => (
            <li key={r.id} className="card" style={{ padding: 10, opacity: r.hidden ? 0.6 : 1 }}>
              <small className="muted"><Who x={r} />{r.op && " · صاحب السؤال"}{r.best && " · ✅ الحل"} · 👍 {r.votes} · {ago(r.created_at)}{r.hidden && " · 🚩 مخفي"}{r.reports > 0 && ` · ${r.reports} بلاغ`}</small>
              <p dir="auto" style={{ margin: "6px 0", whiteSpace: "pre-wrap" }}>{r.body}</p>
              <button className="btn ghost sm" onClick={() => toggle(r)}>{r.hidden ? "↩️ أظهره" : "🙈 اخفيه"}</button>
            </li>
          ))}
        </ul>
        <div className="rm-compose" data-open="true">
          <textarea dir="auto" rows={2} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="رد باسم «🤖 توقّع»…" />
          <div className="rm-compose-row"><span /><button className="btn primary" disabled={busy || !reply.trim()} onClick={send}>{busy ? "…" : "رد"}</button></div>
        </div>
      </section>
      {who && <StudentDrawer id={who} onClose={() => onWho(null)} onChanged={() => {}} />}
    </div>
  );
}
