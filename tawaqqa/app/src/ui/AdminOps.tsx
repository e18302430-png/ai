import { useState } from "react";
import type { AdminOps, TeamReport } from "../lib/api";
import { StudentDrawer } from "../screens/AdminStudents";

const KIND: Record<string, string> = {
  queue_answer: "📬 جاوب سؤال متأجل",
  analysis_failed: "🛠️ تحليل فشل ← بعتله الحل",
  problem: "🧩 مشكلة عند طالب ← بعتله الحل",
  ticket: "🎧 رد على رسالة دعم",
  payment_wait: "⏰ دفع مستني ← نبّهك",
  spike: "🚨 مشكلة عند طلاب كتير",
  stuck_refund: "↩️ تحليل علّق ← رجّع الرصيد",
  follow_up: "🧲 موظف المتابعة",
  sales: "💳 موظف الاشتراكات",
  aftercare: "🔄 موظف ما بعد المشكلة",
};
const WHY: Record<string, Record<string, string>> = {
  follow_up: { files: "📂 مش لاقي ملفات", how: "🤔 مش فاهم أبدأ إزاي", later: "⏳ الامتحان لسه بعيد", other: "💬 حاجة تانية" },
  sales: { price: "💸 السعر عالي", how: "❓ مش فاهم الدفع", wallet: "📱 معندوش محفظة", later: "⏳ لسه بيفكر" },
};

/** «👥 فريق توقّع»: each employee's week — who they reached, who moved after, and what students said stopped them. */
function TeamRow({ icon, name, goal, s, kind }: { icon: string; name: string; goal: string; s: TeamReport["follow_up"]; kind: "follow_up" | "sales" }) {
  const pct = s.reached ? Math.min(100, Math.round((s.moved / s.reached) * 100)) : 0;
  const why = Object.entries(s.why ?? {}).sort((a, b) => b[1] - a[1]);
  return (
    <div className="team-row">
      <div className="row wrap" style={{ gap: 8, alignItems: "baseline" }}>
        <b>{icon} {name}</b>
        <span className="muted small" style={{ flex: "1 1 160px" }}>{goal}</span>
        <b>{s.moved}/{s.reached}</b>
      </div>
      <div className="team-bar" role="img" aria-label={`${pct}%`}><i style={{ width: `${pct}%` }} /></div>
      <small className="muted">{s.reached ? `كلّم ${s.reached} طالب · اتحرك بعدها ${s.moved} (${pct}%)` : "لسه ماكلّمش حد — بيشتغل كل ساعة من 10 الصبح لـ 10 بالليل."}</small>
      {why.length > 0 && <small className="team-why">قالوا إيه اللي موقفهم: {why.map(([k, n]) => `${WHY[kind][k] ?? k} ×${n}`).join(" · ")}</small>}
    </div>
  );
}
const ago = (iso: string) => { const m = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60_000)); return m < 60 ? `من ${m} د` : `من ${Math.round(m / 60)} س`; };

/**
 * «📜 سجل الموظفين»: everything the bot did in the last 24 hours + the follow-up / subscriptions week.
 * Fed by «🤖 الموظفين» (one request for the whole page); never «بنحمّل…» forever.
 */
export function AdminOpsCard({ data: d, error }: { data: AdminOps | null; error?: string | null }) {
  const [open, setOpen] = useState<string | null>(null);
  if (!d) return <p className="muted small">{error ? "مقدرناش نجيب السجل — دوس ↻ فوق." : "بنحمّل…"}</p>;
  if (!d.ready) return <p className="ai-setup">⚙️ عشان الموظف يسجّل شغله: شغّل ملف <b>0032_ops_bot_room_v2.sql</b> في Supabase ← SQL Editor (مرة واحدة).</p>;
  const total = Object.values(d.today ?? {}).reduce((a, b) => a + (Number(b) || 0), 0);
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="ai-tiles">
        <div className="ai-tile live"><b>{total}</b><small>🤖 تصرّف لوحده</small></div>
        {Object.entries(d.today ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => <div key={k} className="ai-tile"><b>{n}</b><small>{KIND[k] ?? k}</small></div>)}
      </div>
      {d.team && (
        <div className="team">
          <h4>👥 الفريق — آخر {d.team.days} أيام</h4>
          <TeamRow icon="🧲" name="المتابعة" goal="اللي سجلوا ومحلّلوش أو اختفوا ← يحلّلوا ويرجعوا" s={d.team.follow_up} kind="follow_up" />
          <TeamRow icon="💳" name="الاشتراكات" goal="اللي فتحوا الدفع ومادفعوش ← يدفعوا" s={d.team.sales} kind="sales" />
        </div>
      )}
      {!d.recent.length ? <p className="ah-clear">✅ مفيش مشاكل محتاجة تدخّل في آخر 24 ساعة.</p> : (
        <ul className="stack ops-log" style={{ listStyle: "none", padding: 0, margin: 0, gap: 6 }}>
          {d.recent.map((r) => (
            <li key={r.id} className="row" style={{ gap: 8, alignItems: "baseline", fontSize: 13, opacity: r.ok ? 1 : 0.7 }}>
              <span>{(KIND[r.kind] ?? r.kind).split(" ")[0]}</span>
              <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{r.name ? <button className="link-btn" onClick={() => setOpen(r.user_id)}>{r.name}</button> : <b>كل الطلاب</b>} · {r.action}</span>
              <small className="muted" style={{ flex: "none" }}>{ago(r.created_at)}</small>
            </li>
          ))}
        </ul>
      )}
      <small className="muted">بيشتغل لوحده أول ما المشكلة تحصل. تقدر توقّف أي موظف من الزرار بتاعه فوق.</small>
      {open && <StudentDrawer id={open} onClose={() => setOpen(null)} onChanged={() => {}} />}
    </div>
  );
}
