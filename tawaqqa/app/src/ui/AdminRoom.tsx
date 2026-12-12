import { useEffect, useState } from "react";
import { adminErrorText } from "../lib/adminText";
import { adminApi, roomReady } from "../lib/api";
import { StudentDrawer } from "../screens/AdminStudents";

type Item = { id: string; user_id: string; body: string; reports: number; created_at: string; kind: "سؤال" | "رد" };

/** «🚩 بلاغات أوضة الدفعة»: anything 3 students reported is hidden; the admin keeps it hidden or brings it back. */
export function AdminRoomCard() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [ready, setReady] = useState<boolean | null>(null);
  useEffect(() => { void roomReady().then(setReady); }, []);
  const load = () => adminApi.roomFlagged().then((d) => setItems([...d.posts.map((p) => ({ ...p, kind: "سؤال" as const })), ...d.replies.map((r) => ({ ...r, kind: "رد" as const }))])).catch((e) => setErr(adminErrorText(e)));
  useEffect(() => { if (ready) void load(); }, [ready]);
  if (ready === false)
    return (
      <section className="ah-card">
        <h3>💬 أوضة الدفعة مقفولة لسه</h3>
        <p className="ai-setup">⚙️ عشان الأوضة تظهر للطلاب: افتح Supabase ← SQL Editor، الصق ملف <b>0031_batch_room.sql</b> ودوس Run (مرة واحدة). أول ما يخلص، تاب «💬 الدفعة» وكارت الرئيسية هيظهروا لوحدهم.</p>
      </section>
    );
  if (err) return null;
  if (!items?.length) return null; // nothing reported: no card
  return (
    <section className="ah-card">
      <h3>🚩 بلاغات أوضة الدفعة ({items.length})</h3>
      <p className="muted small">دول اتخفوا لوحدهم بعد 3 بلاغات. الطلاب مش شايفين أسماء بعض — إنت بس تقدر تعرف مين كتب.</p>
      <ul className="stack" style={{ listStyle: "none", padding: 0, margin: 0 }}>
        {items.map((x) => (
          <li key={x.id} className="card" style={{ padding: 10 }}>
            <small className="muted">{x.kind} · {x.reports} بلاغات · {new Date(x.created_at).toLocaleString("ar-EG")}</small>
            <p dir="auto" style={{ margin: "6px 0", whiteSpace: "pre-wrap" }}>{x.body}</p>
            <div className="row" style={{ gap: 8 }}>
              <button className="btn ghost" onClick={() => setOpen(x.user_id)}>👤 مين كتبها</button>
              <button className="btn ghost" onClick={() => adminApi.roomRestore(x.id).then(load)}>↩️ رجّعها (البلاغ غلط)</button>
            </div>
          </li>
        ))}
      </ul>
      {open && <StudentDrawer id={open} onClose={() => setOpen(null)} onChanged={() => {}} />}
    </section>
  );
}
