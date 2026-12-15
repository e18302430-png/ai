import { useCallback, useEffect, useState } from "react";
import { accountLabel, isPhoneAlias, phoneOfAlias } from "../lib/phoneLogin";
import { waLink } from "../lib/config";
import { StudentStoryCard } from "../ui/StudentStory";
import { adminApi, type AdminInsights, type AdminStudentDetail, type AdminStudentRow } from "../lib/api";
import { decodeFingerprints } from "../lib/fingerprint";
import { WALLS } from "../lib/track";
import { decodePlace, placeLabel } from "../lib/studentProfile";
import { useT } from "../ui/context";

const fmt = (d?: string | null) => (d ? new Date(d).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" }) : "—");
const ago = (d?: string | null) => {
  if (!d) return "—";
  const m = Math.round((Date.now() - Date.parse(d)) / 60000);
  return m < 60 ? `من ${m} د` : m < 1440 ? `من ${Math.round(m / 60)} س` : `من ${Math.round(m / 1440)} يوم`;
};
const paid = (r: { paid_until: string | null }) => !!r.paid_until && Date.parse(r.paid_until) > Date.now();

/** Screen names from the app's visit tracking, in plain Arabic. */
const SCREENS: Record<string, string> = {
  landing: "الصفحة الرئيسية (قبل الدخول)", loading: "شاشة التحميل", need_profile: "استكمال البيانات (الاسم والرقم)", suspended: "شاشة الحساب الموقوف",
  new: "رفع ملفات / مادة جديدة", processing: "التحليل شغّال", ready: "التحليل خلص", result: "نتيجة المادة", ask: "اسأل المدرّس", reading: "القراءة", home: "الرئيسية",
};
const screenLabel = (p: string) => `«${SCREENS[p] ?? (p || "—")}»`;

const ACTION_AR: Record<string, string> = {
  "use:analysis": "عمل تحليل مادة", "use:tutor": "سأل المدرّس", "use:tutor_daily": "سأل المدرّس (اليومي)", "use:scan": "نضّف صفحات", "use:qbank": "ولّد بنك أسئلة",
  "use:book": "لخّص كتاب", "use:grade": "صحّح إجابة", "use:audio": "فرّغ محاضرة صوتية", "use:voice": "بودكاست بصوت بشري",
  new_device: "دخل من جهاز جديد", refund_failed: "⚠️ رجوع الرصيد اتأخر (السيستم بيرجّعه لوحده خلال دقايق)", device_blocked: "⛔ اتمنع: الأجهزة بتتغير كتير (غالبًا الحساب متشارك)", device_swap: "🔄 جهاز جديد بدّل جهاز قديم", parallel_use: "⚠️ استخدام من جهازين في نفس الوقت",
  "admin:suspend": "🛡️ الإدارة علّقت الحساب", "admin:unsuspend": "🛡️ الإدارة رجّعت الحساب", "admin:activate": "🛡️ الإدارة فعّلت الاشتراك", "admin:deactivate": "🛡️ الإدارة وقفت الاشتراك", "admin:reset_devices": "🛡️ الإدارة مسحت الأجهزة", "admin:max_devices": "🛡️ الإدارة غيّرت حد الأجهزة", "admin:temp_password": "🔑 الإدارة عملت كلمة سر مؤقتة",
};
const actionLabel = (a: string) => ACTION_AR[a]
  ?? (a.startsWith("quota_hit:") ? `خلص رصيد: ${a.slice(10)}`
  // «🧾 سجل الرصيد»: every credit taken and given back.
  : a.startsWith("credit_used:") ? `🧾 اتخصم من رصيده: ${(ACTION_AR[`use:${a.slice(12)}`] ?? a.slice(12))}`
  : a.startsWith("credit_refunded:") ? `↩️ رجعله رصيد: ${(ACTION_AR[`use:${a.slice(16)}`] ?? a.slice(16))}`
  : a);

/** «الطلاب» — every registered student, everything they do, and full control over the account. */
export function AdminStudents() {
  const { lang } = useT();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [rows, setRows] = useState<AdminStudentRow[] | null>(null);
  const [totals, setTotals] = useState<{ total: number; paid: number; active7: number; suspended: number; activeToday?: number; active30?: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(() => {
    setErr(null);
    adminApi.studentsWithTotals(q, status).then((r) => { setRows(r.items); if (r.totals) setTotals(r.totals); }).catch(() => setErr("مقدرناش نجيب الطلاب. اتأكد إنك أدمن وإن migration 0011 اتشغّل."));
  }, [q, status]);
  useEffect(() => {
    const id = setTimeout(load, 300);
    return () => clearTimeout(id);
  }, [load]);

  // Whole-platform numbers from the server; the list below is capped and follows the search/filter.
  const total = totals?.total ?? (rows ? rows.filter((r) => r.role !== "admin").length : "…");
  const paidN = totals?.paid ?? rows?.filter(paid).length ?? "…";
  const susp = totals?.suspended ?? rows?.filter((r) => r.status === "suspended").length ?? "…";
  const active7 = totals?.active7 ?? rows?.filter((r) => r.last_seen && Date.now() - Date.parse(r.last_seen) < 7 * 86_400_000).length ?? "…";

  return (
    <div className="stack admin-zone">
      <div className="adm-kpis">
        <div><b>{total}</b><span>طالب مسجّل</span></div>
        <div><b>{paidN}</b><span>مشترك دلوقتي</span></div>
        <div><b>{totals?.activeToday ?? "…"}</b><span>فتحوا النهارده</span></div>
        <div><b>{active7}</b><span>نشط آخر 7 أيام</span></div>
        <div><b>{totals?.active30 ?? "…"}</b><span>نشط آخر 30 يوم</span></div>
        <div><b>{susp}</b><span>معلّق</span></div>
      </div>
      <ActiveStrip total={typeof total === "number" ? total : null} />
      <div className="row wrap" style={{ gap: 8 }}>
        <input className="input" style={{ flex: "1 1 240px" }} placeholder={lang === "ar" ? "دوّر بالاسم أو الإيميل أو رقم الموبايل" : "Search name, email or phone"} value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="seg" role="group">
          {[["", "الكل"], ["today", "📅 النهارده"], ["paid", "مشتركين"], ["active", "نشطين"], ["suspended", "معلّقين"]].map(([v, l]) => <button key={v} aria-pressed={status === v} onClick={() => setStatus(v)}>{l}</button>)}
        </div>
      </div>
      {err && <div className="error small">{err}</div>}
      {!rows && !err && <p className="muted">…</p>}
      <div className="adm-list">
        {rows?.map((r) => (
          <button key={r.id} className={`adm-row ${r.status === "suspended" ? "susp" : ""}`} onClick={() => setOpen(r.id)}>
            <span className="adm-av">{(r.full_name || accountLabel(r.email) || "?").trim().charAt(0).toUpperCase()}</span>
            <span className="adm-who">
              <b>{r.full_name || "—"} {r.role === "admin" && <span className="pill brand" style={{ fontSize: 11 }}>أدمن</span>}</b>
              <span className="tiny muted" dir="ltr">{accountLabel(r.email)} · {r.whatsapp ?? "—"}</span>
              <span className="tiny muted">{placeLabel(decodePlace(r.track), "ar") || "لسه مكمّلش بياناته"}</span>
            </span>
            <span className="adm-tags">
              {r.status === "suspended" ? <span className="adm-tag bad">معلّق</span> : paid(r) ? <span className="adm-tag ok">مشترك</span> : <span className="adm-tag">مجاني</span>}
              <span className="tiny muted">{r.analyses} تحليل · {ago(r.last_seen)}</span>
            </span>
          </button>
        ))}
        {rows && rows.length === 0 && <p className="muted small">مفيش طلاب بالبحث ده.</p>}
      </div>
      {open && <StudentDrawer id={open} onClose={() => setOpen(null)} onChanged={load} />}
    </div>
  );
}

/**
 * «👥 النشطين يوميًا»: signed-in students per day for 14 days (from the visits log, people not devices), plus
 * today's split: came back vs new, and «منتظمين» (opened it on 3+ days this week). Read-only; hides itself
 * when the insights endpoint isn't ready.
 */
function ActiveStrip({ total }: { total: number | null }) {
  const [d, setD] = useState<AdminInsights | null>(null);
  useEffect(() => { adminApi.insights(14).then(setD).catch(() => setD(null)); }, []);
  if (!d?.ready || !d.active) return null;
  const days = d.days.map((x) => ({ day: x.day, n: x.active ?? 0 }));
  const max = Math.max(1, ...days.map((x) => x.n));
  const avg = Math.round(days.slice(-7).reduce((a, x) => a + x.n, 0) / Math.max(1, Math.min(7, days.length)));
  const pct = (n: number) => (total ? `${Math.round((100 * n) / total)}٪ من المسجّلين` : "");
  return (
    <section className="card" style={{ padding: 14 }} aria-label="الطلاب النشطين يوميًا">
      <b>👥 الطلاب اللي بيستخدموا المنصة</b>
      <div className="adm-kpis" style={{ marginTop: 10 }}>
        <div><b>{d.active.today}</b><span>دخلوا حساباتهم النهارده</span></div>
        <div><b>{d.active.returning}</b><span>منهم رجعوا (مش جداد)</span></div>
        <div><b>{d.active.regulars}</b><span>منتظمين (٣ أيام+ الأسبوع ده)</span></div>
        <div><b>{avg}</b><span>متوسط يومي (آخر ٧ أيام)</span></div>
      </div>
      <div dir="ltr" style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 90, marginTop: 12 }} role="img" aria-label={days.map((x) => `${x.day}: ${x.n}`).join("، ")}>
        {days.map((x) => (
          <div key={x.day} title={`${x.day}: ${x.n} طالب`} style={{ flex: 1, display: "grid", alignItems: "end", height: "100%" }}>
            <div style={{ height: `${Math.max(3, (88 * x.n) / max)}%`, background: "var(--brand, #2445C8)", borderRadius: "4px 4px 0 0", opacity: x.day === days[days.length - 1].day ? 1 : 0.55 }} />
          </div>
        ))}
      </div>
      <p className="tiny muted" style={{ margin: "6px 0 0" }}>آخر ١٤ يوم: كل عمود = عدد الطلاب اللي دخلوا حساباتهم في اليوم ده. {d.active.week} طالب فتحوا الأسبوع ده ({pct(d.active.week)}).</p>
    </section>
  );
}

export function StudentDrawer({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const [d, setD] = useState<AdminStudentDetail | null>(null);
  /** «🔑 كلمة سر مؤقتة»: a WhatsApp link to the account's OWN number only. */
  const [wa, setWa] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [reason, setReason] = useState("");
  const [confirmDel, setConfirmDel] = useState("");
  const [tab, setTab] = useState<"info" | "journey" | "activity" | "devices" | "money">("info");
  const load = useCallback(() => {
    adminApi.student(id).then(setD).catch(() => setMsg({ ok: false, text: "مقدرناش نفتح بيانات الطالب." }));
  }, [id]);
  useEffect(load, [load]);

  async function act(body: { action: string; reason?: string; days?: number; n?: number; confirm?: string }, done: string) {
    setBusy(true);
    setMsg(null);
    try {
      const r = await adminApi.act(id, body) as { ok: boolean; paid_until?: string; password?: string };
      // The temporary password goes ONLY to the account's own number (never to whoever asked for it).
      const own = r.password ? phoneOfAlias(d?.profile?.email) : null;
      setWa(r.password && own ? waLink(`20${own.slice(1)}`, `أهلًا من فريق توقّع 👋\nكلمة السر المؤقتة لحسابك: ${r.password}\nادخل برقمك وبيها، وبعدين غيّرها من الإعدادات ← «🔑 غيّر كلمة السر».`) : null);
      setMsg({ ok: true, text: r.password ? `${done} ${r.password} — ابعتها من الزرار تحت: بيفتح واتساب على رقم الحساب نفسه بس.` : r.paid_until ? `${done} — لحد ${fmt(r.paid_until)}` : done });
      onChanged();
      if (body.action === "delete") return onClose();
      load();
    } catch (e) {
      const code = (e as { code?: string }).code ?? "";
      setMsg({ ok: false, text: code === "self" ? "مينفعش تعمل كده على حسابك إنت." : code === "is_admin" ? "ده حساب أدمن — شيله من المشرفين الأول." : "محصلش، جرّب تاني." });
    } finally {
      setBusy(false);
    }
  }

  const p = d?.profile;
  const susp = p?.status === "suspended";
  return (
    <div className="adm-back" onClick={onClose}>
      <aside className="adm-drawer" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <button className="lp-sheet-x" onClick={onClose} aria-label="قفل">×</button>
        {!d ? (
          // A failed load says so (with a retry) instead of «…» forever.
          msg && !msg.ok ? <div className="stack"><div className="error small">{msg.text}</div><button className="btn ghost" onClick={() => { setMsg(null); load(); }}>جرّب تاني ↻</button></div> : <p className="muted">…</p>
        ) : (
          <div className="stack">
            <div>
              <h3 style={{ fontSize: 20 }}>{p!.full_name || "—"}</h3>
              <div className="tiny muted" dir="ltr">{accountLabel(p!.email)} · {p!.whatsapp ?? "—"}</div>
              <div className="small">{placeLabel(decodePlace(p!.track), "ar")}</div>
              <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
                {susp ? <span className="adm-tag bad">معلّق{p!.suspended_reason ? `: ${p!.suspended_reason}` : ""}</span> : paid(p!) ? <span className="adm-tag ok">مشترك لحد {fmt(p!.paid_until)}</span> : <span className="adm-tag">مجاني</span>}
                <span className="adm-tag">آخر ظهور {ago(p!.last_seen)}</span>
              </div>
            </div>

            {d.story && <StudentStoryCard story={d.story} />}

            <MessageStudent id={id} name={p!.full_name} paid={paid(p!)} compact />

            <section className="adm-actions">
              <b className="small">التحكم في الحساب</b>
              <div className="row wrap" style={{ gap: 6 }}>
                <button className="btn primary" disabled={busy} onClick={() => act({ action: "activate" }, "✓ اتفعّل الاشتراك للترم")}>✅ فعّل للترم</button>
                <button className="btn" disabled={busy} onClick={() => act({ action: "activate", days: 30 }, "✓ اتفعّل 30 يوم")}>فعّل 30 يوم</button>
                <button className="btn" disabled={busy} onClick={() => act({ action: "activate", days: 1 }, "✓ اتفعّل 24 ساعة")}>تجربة 24 ساعة</button>
                {paid(p!) && <button className="btn" disabled={busy} onClick={() => act({ action: "deactivate" }, "✓ وقف الاشتراك")}>⏹ وقّف الاشتراك</button>}
              </div>
              {susp ? (
                <button className="btn" disabled={busy} onClick={() => act({ action: "unsuspend" }, "✓ الحساب رجع شغال")}>▶️ رجّع الحساب</button>
              ) : (
                <div className="row wrap" style={{ gap: 6 }}>
                  <input className="input" style={{ flex: "1 1 180px" }} placeholder="سبب التعليق (الطالب هيشوفه)" value={reason} onChange={(e) => setReason(e.target.value.slice(0, 300))} />
                  <button className="btn" disabled={busy} onClick={() => act({ action: "suspend", reason: reason.trim() || undefined }, "✓ الحساب اتعلّق")}>⏸ علّق الحساب</button>
                </div>
              )}
              <div className="row wrap" style={{ gap: 6 }}>
                <button className="btn" disabled={busy} onClick={() => act({ action: "reset_devices" }, "✓ الأجهزة اتمسحت — يقدر يدخل من جهاز جديد")}>📱 امسح الأجهزة</button>
                {/* «📱 نسي كلمة السر»: phone accounts only (no email, no SMS). */}
                {isPhoneAlias(p!.email) && <button className="btn" disabled={busy} onClick={() => { if (confirm(`كلمة سر مؤقتة جديدة لـ ${accountLabel(p!.email)}؟ القديمة هتبطل.`)) void act({ action: "temp_password" }, "🔑 كلمة السر المؤقتة:"); }}>🔑 كلمة سر مؤقتة</button>}
                <span className="small">حد الأجهزة:</span>
                {[1, 2, 3].map((n) => <button key={n} className="btn" aria-pressed={p!.max_devices === n} disabled={busy} onClick={() => act({ action: "max_devices", n }, `✓ الحد بقى ${n}`)}>{n}</button>)}
              </div>
              <details className="adm-danger">
                <summary>🗑️ حذف الحساب نهائيًا</summary>
                <p className="tiny">ده بيمسح الطالب وكل تحليلاته ومدفوعاته ومش بيرجع. اكتب DELETE للتأكيد:</p>
                <div className="row" style={{ gap: 6 }}>
                  <input className="input" dir="ltr" value={confirmDel} onChange={(e) => setConfirmDel(e.target.value)} placeholder="DELETE" />
                  <button className="btn" style={{ borderColor: "var(--bad)", color: "var(--bad)" }} disabled={busy || confirmDel !== "DELETE"} onClick={() => act({ action: "delete", confirm: "DELETE" }, "✓ الحساب اتحذف")}>احذف</button>
                </div>
              </details>
              {msg && <div className={msg.ok ? "banner small" : "error small"}>{msg.text}</div>}
              {wa && <a className="btn primary" href={wa} target="_blank" rel="noreferrer" onClick={() => setWa(null)}>💬 ابعت كلمة السر على واتساب رقمه</a>}
            </section>

            <div className="studio-tabs" role="tablist">
              {([["info", "البيانات"], ["journey", `رحلته (${d.journey?.length ?? 0})`], ["activity", `النشاط (${d.activity.length})`], ["devices", `الأجهزة (${d.devices.length})`], ["money", "الاشتراك والاستخدام"]] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}
            </div>

            {tab === "info" && (
              <div className="adm-kv small">
                <span>اتسجّل</span><b>{fmt(d.auth?.created_at ?? (p!.created_at as string))}</b>
                <span>آخر دخول</span><b>{fmt(d.auth?.last_sign_in_at)}</b>
                <span>طريقة الدخول</span><b>{d.auth?.providers.join("، ") || "—"}</b>
                <span>المرحلة</span><b>{p!.level === "university" ? "جامعة" : "ثانوي"}</b>
                <span>قاصر</span><b>{(p as Record<string, unknown>).is_minor ? "أيوه (موافقة ولي الأمر: " + ((p as Record<string, unknown>).guardian_consent ? "✓" : "✗") + ")" : "لأ"}</b>
                <span>رقم ولي الأمر</span><b dir="ltr">{((p as Record<string, unknown>).parent_whatsapp as string) || "—"}</b>
                <span>المواد ({d.analyses.length})</span><b>{d.analyses.map((a) => a.subject).join("، ") || "—"}</b>
                <span>رسايل الدعم</span><b>{(() => {
                  // From the story: only what still waits on us is «مفتوح»; answered/closed ones are history.
                  const tk = (d.story?.items ?? []).filter((i) => i.kind === "ticket");
                  if (!tk.length) return d.tickets.length ? `${d.tickets.length} رسالة` : "—";
                  const mine = tk.filter((i) => i.state === "waiting_you").length;
                  const his = tk.filter((i) => i.state === "waiting_student").length;
                  const done = tk.length - mine - his;
                  return [mine ? `🔴 ${mine} مستنية ردك` : "", his ? `🟡 ${his} رديت ومستني رده` : "", done ? `✅ ${done} خلصت` : ""].filter(Boolean).join(" · ") || "—";
                })()}</b>
              </div>
            )}
            {tab === "info" && d.twin && d.twin.subjects.length > 0 && (
              <div className="card stack adm-twin" style={{ gap: 6, marginTop: 8 }}>
                <b>🧬 هو واقف فين؟ <small className="muted">{d.twin.total.mastered} من {d.twin.total.topics} درس اتقنهم · {d.twin.total.openMistakes} غلطة لسه مفتوحة{d.twin.nextExam ? ` · أقرب امتحان ${d.twin.nextExam.subject} بعد ${d.twin.nextExam.days} يوم` : ""}</small></b>
                {d.twin.subjects.map((s) => (
                  <div key={s.analysisId} className="small">
                    <b>{s.subject}</b> — مؤشر استعداد {s.readiness}% (تقدير من مذاكرته، مش درجة) · ✅ {s.counts.mastered} · 🟡 {s.counts.learning} · ⚪ {s.counts.new}{s.openMistakes ? ` · 📕 ${s.openMistakes} غلطة` : ""}{s.examInDays !== null ? ` · امتحان بعد ${s.examInDays} يوم` : ""}
                    {s.weakest.length > 0 && <div className="muted">محتاج يذاكر: {s.weakest.join("، ")}</div>}
                  </div>
                ))}
              </div>
            )}
            {tab === "journey" && (
              <ol className="adm-feed">
                <li className="muted small">كل شاشة فتحها الطالب وأي مشكلة قابلها، الأحدث فوق. لو آخر حاجة «مشكلة» يبقى غالبًا ده اللي وقّفه.</li>
                {(d.journey ?? []).map((j, i) => (
                  <li key={i} className={j.kind === "problem" && !WALLS.has(j.code ?? "") ? "warn" : ""}>
                    <span>{j.kind === "problem" && j.code === "quota_exceeded" ? `💳 رصيده المجاني خلص${j.path ? ` في ${screenLabel(j.path)}` : ""} — عايز يكمّل (فرصة اشتراك، موظف الاشتراكات هيكلّمه)`
                      : j.kind === "problem" && j.code === "exam_blackout" ? `⏸️ حاول يستخدم المدرّس وقت الامتحانات الرسمية (موقوف بقصد)`
                      : j.kind === "problem" ? `⚠️ مشكلة: ${j.code || "غير معروفة"}${j.path ? ` (في ${screenLabel(j.path)})` : ""}` : `👁️ فتح ${screenLabel(j.path)}`}</span>
                    {j.kind === "problem" && !WALLS.has(j.code ?? "") && j.message && <code className="tiny" dir="ltr" style={{ display: "block", whiteSpace: "pre-wrap", wordBreak: "break-word", opacity: 0.8 }}>{j.message}</code>}
                    <span className="tiny muted">{fmt(j.created_at)}</span>
                  </li>
                ))}
                {!d.journey?.length && <li className="muted small">لسه مفيش زيارات مسجّلة بعد ما سجّل.</li>}
              </ol>
            )}
            {tab === "activity" && (
              <ol className="adm-feed">
                {d.activity.map((a, i) => (
                  <li key={i} className={/blocked|parallel/.test(a.action) ? "warn" : a.action.startsWith("admin:") ? "adm" : ""}>
                    <span>{actionLabel(a.action)}</span>
                    <span className="tiny muted">{fmt(a.created_at)}{a.ip ? ` · ${a.ip}` : ""}</span>
                  </li>
                ))}
                {d.activity.length === 0 && <li className="muted small">لسه مفيش نشاط مسجّل.</li>}
              </ol>
            )}
            {tab === "devices" && (
              <div className="stack" style={{ gap: 6 }}>
                {d.devices.map((v) => (
                  <div key={v.device} className="adm-device small">
                    <b dir="ltr">{v.user_agent?.match(/\(([^)]+)\)/)?.[1]?.slice(0, 50) ?? "جهاز"}</b>
                    <span className="tiny muted">أول مرة {fmt(v.first_seen)} · آخر مرة {fmt(v.last_seen)} · {v.ip}</span>
                  </div>
                ))}
                {d.devices.length === 0 && <p className="muted small">مفيش أجهزة مسجّلة.</p>}
              </div>
            )}
            {tab === "money" && (
              <div className="stack small">
                <b>المدفوعات</b>
                {d.payments.length ? d.payments.map((m) => <div key={m.id}>{m.amount_egp} جنيه · {m.method} · {m.status} · {fmt(m.created_at)}</div>) : <span className="muted">مفيش مدفوعات.</span>}
                <b>الاستخدام</b>
                {d.usage.length ? d.usage.map((u, i) => <div key={i}>{u.kind} ({u.period}): {u.used}</div>) : <span className="muted">لسه ما استخدمش.</span>}
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}

/** «تتبّع تسريب» — paste text copied from a WhatsApp/Telegram group → who leaked it. */
export function LeakTrace() {
  const [text, setText] = useState("");
  const [res, setRes] = useState<{ prefix: string; items: Awaited<ReturnType<typeof adminApi.trace>> }[] | null>(null);
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    const prefixes = decodeFingerprints(text);
    const out = [];
    for (const prefix of prefixes) out.push({ prefix, items: await adminApi.trace(prefix).catch(() => []) });
    setRes(out);
    setBusy(false);
  }
  return (
    <div className="stack admin-zone">
      <section className="card stack">
        <h3>🕵️ تتبّع تسريب</h3>
        <p className="muted small">أي كلام بيتنسخ من المنصة بيتحط جواه بصمة مخفية فيها رقم حساب الطالب. لو لقيت أسئلة أو ملخص من «توقّع» متنزّل في جروب، انسخ الكلام من الجروب والصقه هنا — هنقولك مين اللي نسخه. (والصور عليها اسم الطالب ورقمه كعلامة مائية.)</p>
        <textarea className="input" rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder="الصق الكلام المتسرّب هنا" />
        <button className="btn primary" disabled={busy || text.length < 10} onClick={run}>{busy ? "…" : "اكشف"}</button>
        {res && res.length === 0 && <div className="banner small">مفيش بصمة في الكلام ده — يا إما مش من المنصة، يا إما اتكتب من جديد بإيد. لو معاك صورة، العلامة المائية عليها بتبيّن الاسم وآخر 4 أرقام.</div>}
        {res?.map((r) => (
          <div key={r.prefix} className="card stack" style={{ borderColor: "var(--bad)" }}>
            <b>البصمة: <span dir="ltr">{r.prefix}</span></b>
            {r.items.length ? r.items.map((s) => <div key={s.id} className="small">{s.full_name || "—"} · <span dir="ltr">{accountLabel(s.email)} · {s.whatsapp}</span></div>) : <span className="small muted">البصمة مش مطابقة لأي حساب حالي (ممكن الحساب اتحذف).</span>}
          </div>
        ))}
      </section>
    </div>
  );
}

/** «📣 إعلان للطلاب» — email + Telegram to every student (new feature, exam tips, offers…). */
export function Broadcast() {
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [audience, setAudience] = useState<"all" | "paid" | "free">("all");
  const [busy, setBusy] = useState<"test" | "all" | null>(null);
  const [res, setRes] = useState<{ ok: boolean; lines: string[] } | null>(null);
  const why = !subject.trim() ? "اكتب عنوان الإعلان" : subject.trim().length < 3 ? "العنوان قصير (3 حروف على الأقل)" : text.trim().length < 10 ? "اكتب الرسالة (10 حروف على الأقل)" : null;
  const who = audience === "all" ? "كل الطلاب" : audience === "paid" ? "المشتركين" : "غير المشتركين";
  async function send(test: boolean) {
    if (!test && !window.confirm(`هيتبعت الإعلان لـ ${who} على الإيميل وتيليجرام دلوقتي. متأكد؟`)) return;
    setBusy(test ? "test" : "all");
    setRes(null);
    try {
      const r = await adminApi.broadcast({ subject: subject.trim(), text: text.trim(), audience, test });
      const lines: string[] = [];
      // Email
      if (!r.configured) lines.push("✉️ الإيميل: ⚠️ السيرفر مش شايف RESEND_API_KEY.");
      else if (test) lines.push(r.sent ? "✉️ الإيميل: ✅ وصلت نسخة لإيميلك." : `✉️ الإيميل: ❌ ماتبعتتش${r.emailError ? ` — ${r.emailError}` : ""}`);
      else {
        lines.push(r.total === 0 ? "✉️ الإيميل: مفيش طلاب في الفئة دي مفعّلين الإيميلات." : `✉️ الإيميل: ${r.sent ? "✅" : "❌"} اتبعت لـ ${r.sent} من ${r.total}${r.emailError ? ` — ${r.emailError}` : ""}`);
        if (r.capped) lines.push(`ℹ️ اتبعت لأول ${r.capped} بس على الإيميل النهارده (حد Resend اليومي). الباقيين وصلهم على تيليجرام لو مربوطين، والإيميل هيوصلهم تلقائي على دفعات كل يوم لحد ما الكل ياخده — مش محتاج تعمل حاجة.`);
      }
      // Telegram
      if (r.telegramConfigured === false) lines.push("✈️ تيليجرام: ⚠️ البوت مش متضبط على السيرفر.");
      else if (test) lines.push(r.telegram ? "✈️ تيليجرام: ✅ وصلت نسخة لتيليجرامك." : "✈️ تيليجرام: ⚠️ حسابك مش مربوط بالبوت، فمفيش نسخة تيليجرام ليك.");
      else lines.push(r.telegramTotal ? `✈️ تيليجرام: ✅ اتبعت لـ ${r.telegram ?? 0} من ${r.telegramTotal} طالب مربوط.` : "✈️ تيليجرام: مفيش طلاب مربوطين بالبوت في الفئة دي لسه.");
      setRes({ ok: (r.sent ?? 0) + (r.telegram ?? 0) > 0, lines });
    } catch (e) {
      const code = (e as { code?: string }).code ?? (e as Error).message;
      setRes({ ok: false, lines: [code === "bad_meta" ? "العنوان أو الرسالة قصيرين أو طويلين أوي." : code === "network" ? "مفيش اتصال بالسيرفر — اتأكد من النت وجرّب تاني." : code === "forbidden" || code === "unauthorized" ? "لازم تكون داخل بحساب الأدمن." : `محصلش إرسال (${code}).`] });
    } finally {
      setBusy(null);
    }
  }
  return (
    <div className="stack admin-zone">
      <section className="card stack">
        <h3>📣 إعلان للطلاب على الإيميل وتيليجرام</h3>
        <p className="muted small">ميزة جديدة، نصيحة قبل الامتحانات، عرض… بيوصل لكل طالب في ثواني: على الإيميل (للي مفعّل الإيميلات) وعلى تيليجرام (للي رابط البوت).</p>
        <input className="input" placeholder="العنوان — مثلًا: 🎙️ جديد: سجّل المحاضرة وتوقّع يلخصهالك" value={subject} maxLength={120} onChange={(e) => setSubject(e.target.value)} />
        <textarea className="input" rows={8} maxLength={5000} placeholder={"الرسالة… (سطر فاضي = فقرة جديدة)"} value={text} onChange={(e) => setText(e.target.value)} />
        <div className="seg" role="group" aria-label="مين يوصله">
          {([["all", "كل الطلاب"], ["paid", "المشتركين"], ["free", "غير المشتركين"]] as const).map(([v, l]) => <button key={v} aria-pressed={audience === v} onClick={() => setAudience(v)}>{l}</button>)}
        </div>
        <div className="row wrap" style={{ gap: 8 }}>
          <button className="btn" disabled={!!busy || !!why} onClick={() => send(true)}>{busy === "test" ? "…" : "👀 ابعت تجربة لنفسي"}</button>
          <button className="btn primary" disabled={!!busy || !!why} onClick={() => send(false)}>{busy === "all" ? "بيتبعت…" : `📣 ابعت لـ ${who}`}</button>
        </div>
        {why && <span className="tiny muted">👈 {why}</span>}
        {res && <div className={res.ok ? "banner small" : "error small"}>{res.lines.map((l, i) => <div key={i}>{l}</div>)}</div>}
      </section>
    </div>
  );
}

/**
 * «✉️ ابعتله رسالة» — to THIS student only: Telegram + email + a conversation in their «الدعم».
 * Their answer comes back to you like any support reply (🎧 الدعم + Telegram with a 💬 button).
 */
export function MessageStudent({ id, name, paid, compact = false }: { id: string; name?: string | null; paid?: boolean; compact?: boolean }) {
  const first = (name ?? "").trim().split(/\s+/)[0] || "";
  const hi = first ? `أهلًا يا ${first}` : "أهلًا";
  const TEMPLATES: [string, string][] = [
    ["🙏 شكر + ليه اشتركت؟", `${hi} 🎉 شكرًا إنك اشتركت في توقّع — إنت من أول الناس اللي وثقوا فينا 💜\n\nعندي سؤال واحد بس يفرق معانا جدًا: إيه اللي خلاك تقرر تشترك؟ وإيه أكتر حاجة عجبتك لحد دلوقتي؟`],
    ["❓ محتاج مساعدة؟", `${hi} 👋 معاك فريق توقّع. لو فيه أي حاجة واقفة معاك في المذاكرة أو في المنصة، قولّي هنا وأنا معاك خطوة بخطوة.`],
    ["📸 الإيصال ناقص", `${hi}، وصلنا طلب اشتراكك 🙏 بس محتاجين سكرين شوت التحويل عشان نأكده. ارفعه من صفحة «اشترك» أو رد هنا وقولّي الرقم اللي حوّلت منه والساعة.`],
  ];
  const [open, setOpen] = useState(!compact);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ ok: boolean; text: string } | null>(null);
  if (!open) return <button className="btn" onClick={() => setOpen(true)}>✉️ ابعتله رسالة</button>;
  async function send() {
    setBusy(true);
    setRes(null);
    try {
      const r = await adminApi.message(id, text.trim());
      if (!r.ok) throw new Error(r.error ?? "failed");
      const where = [r.tg && "تيليجرام ✓", r.push && "🔔 إشعار الموبايل ✓", r.email && "الإيميل ✓"].filter(Boolean).join(" · ");
      const noTg = r.tg ? "" : " · ❌ مش مربوط بتيليجرام";
      setRes({ ok: true, text: where ? `✅ وصلته على: ${where}${noTg} + صفحة «الدعم» عنده. رده هيرجعلك في «🎧 الدعم».` : "✅ اتحفظت في «الدعم» عنده — هيشوفها أول ما يفتح المنصة (مش مربوط بتيليجرام ولا وصله إشعار ولا إيميل)." });
      setText("");
    } catch (e) {
      const code = (e as { code?: string }).code ?? (e as Error).message;
      setRes({ ok: false, text: code === "rate_limited" ? "بعت رسايل كتير في الساعة دي — استنى شوية." : "محصلش إرسال، جرّب تاني." });
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="adm-actions msg-student">
      <b className="small">✉️ ابعت رسالة لـ{first ? ` ${first}` : "لطالب ده"} بس</b>
      <div className="chips">
        {TEMPLATES.filter(([l]) => paid || !l.startsWith("🙏")).map(([l, t]) => <button key={l} type="button" className="pill" style={{ border: 0, cursor: "pointer" }} onClick={() => setText(t)}>{l}</button>)}
      </div>
      <textarea className="input" rows={5} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} placeholder="اكتب رسالتك… هتوصله هو بس على تيليجرام والإيميل، وتتحفظ عنده في «الدعم» عشان يرد عليك." />
      <div className="row wrap" style={{ gap: 8 }}>
        <button className="btn primary" disabled={busy || text.trim().length < 3} onClick={send}>{busy ? "بيتبعت…" : "📩 ابعت"}</button>
        {compact && <button className="btn" onClick={() => setOpen(false)}>إلغاء</button>}
      </div>
      {res && <div className={res.ok ? "banner small" : "error small"}>{res.text}</div>}
    </section>
  );
}

