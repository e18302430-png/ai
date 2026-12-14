import { PlatformHealth } from "../ui/PlatformHealth";
import { AdminOpsCard } from "../ui/AdminOps";
import { AdminTelegramCard } from "../ui/AdminTelegram";
import { AdminInsightsCard } from "../ui/AdminInsights";
import { AdminOnlineCard } from "../ui/AdminOnline";
import { useCallback, useEffect, useState } from "react";
import { adminApi, type AdminOps, type AdminOverview, type AutomationFlags, type NotifyTest, type StaffCard } from "../lib/api";
import { admin, paySettings, type PaySettings } from "../lib/cloudData";
import { PAY_INSTAPAY, PAY_VODAFONE_CASH } from "../lib/config";
import { normalizeEgyptPhone } from "../lib/supabase";
import { TelegramConnect } from "../ui/TelegramConnect";
import { AiCapacityCard } from "../ui/AiCapacity";
import { AnalysisHealthCard } from "../ui/AnalysisHealth";
import { adminErrorText } from "../lib/adminText";
import { num, pulseTiles } from "../lib/adminPulse";
import "./admin-home.css";

export type AdminSection = "today" | "money" | "students" | "support" | "growth" | "team" | "room" | "reach" | "content" | "safety";

function useOverview() {
  const [o, setO] = useState<AdminOverview | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const load = useCallback(() => {
    setLoading(true);
    adminApi.overview().then((x) => { setO(x); setErr(null); }).catch((e) => setErr(adminErrorText(e))).finally(() => setLoading(false));
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 60_000); // live-ish without hammering
    return () => clearInterval(t);
  }, [load]);
  return { o, err, load, loading };
}

/**
 * «🏠 النهارده» — one screen, one question: «إيه اللي مستنيني؟». Five numbers on top (زوار · سجّلوا · دفعوا ·
 * مستني تفعيل · مشاكل), the transfers to check (screenshot inline, one tap), who's online. The rest is folded.
 */
export function AdminToday({ go, pending }: { go: (s: AdminSection) => void; pending?: React.ReactNode }) {
  const { o, err, load, loading } = useOverview();
  const s = o?.stats ?? null;
  const first = !o && !err; // first load still on its way
  const todo = s ? [
    s.pending ? { icon: "💰", text: `${s.pending} دفع مستني تأكيدك — الإيصالات تحت 👇`, go: "money" as const, hot: true } : null,
    s.openTickets ? { icon: "🎧", text: `${s.openTickets} رسالة دعم مفتوحة`, go: "support" as const, hot: true } : null,
    s.problemsToday && s.problemsToday.students >= 5 ? { icon: "🩺", text: `${s.problemsToday.students} طالب قابلوا مشكلة النهارده${s.problemsToday.top ? ` (أكترها: ${s.problemsToday.top})` : ""}`, go: "growth" as const, hot: true } : null,
    o && o.adminTelegram === 0 ? { icon: "📲", text: "اربط تيليجرام بحسابك عشان الإيصالات توصلك على موبايلك", go: "team" as const, hot: false } : null,
    s.refundedToday ? { icon: "↩️", text: `${s.refundedToday} تحليل وقع النهارده ورجّعنا رصيده لوحده`, go: "team" as const, hot: false } : null,
  ].filter((x): x is NonNullable<typeof x> => !!x) : [];
  const hot = todo.filter((t) => t.hot).length;
  const title = first ? "بنجهّز يومك…" : !s ? "مقدرناش نجيب أرقام النهارده" : hot ? `فيه ${hot} ${hot === 1 ? "حاجة مستنياك" : "حاجات مستنياك"} 👇` : "مفيش حاجة مستنياك — كل حاجة ماشية لوحدها ✨";

  return (
    <div className="ah">
      <section className={`ah-hero ${hot ? "busy" : "calm"}`}>
        <div>
          <span className="ah-kicker">{new Date().toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long" })} · بتتحدّث لوحدها</span>
          <h2>{title}</h2>
        </div>
        <button className="ah-refresh" onClick={load} disabled={loading} aria-label="تحديث">↻</button>
      </section>

      <div className="ah-pulse" aria-label="النهارده في أرقام">
        {pulseTiles(s, first).map((t) => (
          <button key={t.key} type="button" className={`ah-pt ${t.tone}`} onClick={() => t.go && go(t.go)}>
            <span aria-hidden>{t.icon}</span>
            <b>{t.value}</b>
            <small>{t.label}</small>
            {t.sub && <em>{t.sub}</em>}
          </button>
        ))}
      </div>
      {err && <div className="error small">{err} <button className="link-btn" onClick={load}>جرّب تاني ↻</button></div>}
      {o && !s && !err && <div className="error small">{adminErrorText(o.statsError || "stats_failed")} <button className="link-btn" onClick={load}>جرّب تاني ↻</button></div>}
      {s?.errors?.length ? <p className="muted small" style={{ margin: 0 }}>⚠️ مقدرناش نحسب: {s.errors.join("، ")} — غالبًا ملف قاعدة بيانات لسه ماتشغّلش (شوف «🛡️ الإعداد والأمان»).</p> : null}

      {todo.length > 0 && (
        <section className="ah-card">
          <h3>👈 محتاج منك</h3>
          <ul className="ah-todo">
            {todo.map((t, i) => (
              <li key={i}><button className={t.hot ? "hot" : ""} onClick={() => go(t.go)}><span>{t.icon}</span><b>{t.text}</b><i>←</i></button></li>
            ))}
          </ul>
        </section>
      )}

      {pending}

      <AiCapacityCard compact />
      <PlatformHealth compact />

      <details className="ah-card ah-fold">
        <summary><h3>📊 أرقام أكتر <small className="muted">الشهر · المشتركين · كل الطلاب</small></h3></summary>
        <div className="ah-kpis">
          <Kpi icon="💵" label="إيراد الشهر" value={s ? (s.revenueMonth === null ? "—" : `${num(s.revenueMonth)} ج`) : undefined} sub={s && s.revenueToday !== null ? `النهارده ${num(s.revenueToday)} ج` : ""} tone="money" loading={first} />
          <Kpi icon="⭐" label="مشتركين دلوقتي" value={s ? num(s.paidNow) : undefined} sub={s && s.students && s.paidNow !== null ? `${Math.round((s.paidNow / s.students) * 100)}% من الطلاب` : ""} loading={first} />
          <Kpi icon="👥" label="كل الطلاب" value={s ? num(s.students) : undefined} sub={s && s.newToday !== null ? `+${s.newToday} النهارده` : ""} loading={first} />
          <Kpi icon="🔮" label="تحليلات النهارده" value={s ? num(s.analysesToday) : undefined} loading={first} />
        </div>
      </details>

      <AdminOnlineCard />
    </div>
  );
}

const RUN_DONE = (what: StaffCard["run"], r: Record<string, number | string | boolean>): string => {
  if (what === "sweep") return `✓ رجّعنا ${r.refunded ?? 0} · اكتمل ${r.done ?? 0}`;
  if (what === "ops") {
    if (r.ran) return `✓ اتفحص دلوقتي: رجّع ${r.refunded ?? 0} · دفع مستني ${r.payments ?? 0} · تنبيهات ${r.alerts ?? 0} · متابعة ${r.follow ?? 0} · اشتراكات ${r.sales ?? 0}`;
    if (r.reason === "off") return "⏸️ موظف الدعم متوقف — شغّله الأول من الزرار.";
    if (r.reason === "migration") return "⚠️ مااشتغلش: محتاج ملف 0032_ops_bot_room_v2.sql في Supabase.";
    return "✓ اتفحص من أقل من 5 دقايق — مفيش داعي تاني دلوقتي.";
  }
  return Number(r.sent ?? 0) ? `✓ اتبعت ${r.sent}` : "✓ اشتغل — مكانش فيه حد محتاج رسالة دلوقتي.";
};

const LEGACY: StaffCard[] = ([
  ["ops_bot", "🤖", "موظف الدعم الفوري", "ops", "افحص دلوقتي"], ["room_daily", "🌅", "سؤال اليوم في أوضة الدفعة", "room", "نزّل سؤال النهارده"],
  ["admin_payment_alerts", "💰", "إشعار الدفع الفوري"], ["daily_admin_report", "📊", "التقرير اليومي", "report", "ابعته دلوقتي"],
  ["weekly_digest", "🗓️", "ملخص الجمعة للطلاب", "weekly", "ابعته دلوقتي"], ["expiry_reminders", "⏳", "تذكير التجديد", "expiry", "شغّله دلوقتي"],
  ["auto_refund_stuck", "↩️", "رجوع الرصيد التلقائي", "sweep", "افحص دلوقتي"],
] as [keyof AutomationFlags, string, string, StaffCard["run"]?, string?][]).map(([flag, icon, name, run, runLabel]) => ({ key: flag, icon, name, job: name, did: "مش عارفين عمل إيه النهارده", status: "unknown" as StaffCard["status"], flag, run, runLabel }));

/** One employee: what it did today, ✅/⚠️/⏸️, the one fix, its switch. */
function StaffRow({ c, on, disabled, go, onSaved }: { c: StaffCard; on: boolean | null; disabled: boolean; go: (s: AdminSection) => void; onSaved: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const badge = c.status === "ok" ? "✅ شغّال" : c.status === "off" ? "⏸️ متوقف" : c.status === "warn" ? "⚠️ محتاج حاجة" : "❔ مش معروف";
  return (
    <li className={`ah-staff ${c.status}`}>
      <span className="ah-ai" aria-hidden>{c.icon}</span>
      <div className="ah-staff-main">
        <div className="ah-staff-top"><b>{c.name}</b><em>{badge}</em></div>
        <small className="ah-did">{c.did}</small>
        {c.fix && <small className="ah-fix">👈 {c.fix}</small>}
        <div className="ah-staff-acts">
          {c.run && on !== false && (
            <button className="link-btn small" disabled={busy} onClick={async () => {
              setBusy(true); setMsg(null);
              try { setMsg(RUN_DONE(c.run, await adminApi.runAutomation(c.run!) as never)); onSaved(); } catch (e) { setMsg(adminErrorText(e)); } finally { setBusy(false); }
            }}>{busy ? "…" : c.runLabel}</button>
          )}
          {c.go && c.status === "warn" && c.go !== "team" && <button className="link-btn small" onClick={() => go(c.go!)}>افتح ←</button>}
        </div>
        {msg && <span className="tiny muted">{msg}</span>}
        <details className="ah-how"><summary>بيعمل إيه؟</summary><small>{c.job}</small></details>
      </div>
      {c.flag && (
        <button role="switch" aria-checked={on === true} aria-label={c.name} className="ah-switch" disabled={disabled || busy || on === null} title={on === null ? "مش عارفين حالته دلوقتي" : undefined} onClick={async () => {
          setBusy(true); setMsg(null);
          try { await adminApi.saveAutomation({ [c.flag!]: !on }); onSaved(); } catch (e) { setMsg(adminErrorText(e)); } finally { setBusy(false); }
        }}><i /></button>
      )}
    </li>
  );
}

/** «🤖 الموظفين والأوتوماتيك» — each employee in one line (did what today, healthy or not), then the details. */
export function AdminTeam({ go }: { go: (s: AdminSection) => void }) {
  const { o, load } = useOverview();
  const [ops, setOps] = useState<AdminOps | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const loadOps = useCallback(() => adminApi.ops().then((x) => { setOps(x); setErr(null); }).catch((e) => setErr(adminErrorText(e))), []);
  useEffect(() => {
    void loadOps();
    const t = setInterval(() => { if (document.visibilityState === "visible") void loadOps(); }, 60_000);
    return () => clearInterval(t);
  }, [loadOps]);
  // No report (older server, or /ops failed): the switches still show from the flags, marked «❔» — never a fake ✅.
  const cards: StaffCard[] = ops?.staff?.length ? ops.staff : (ops || (err && o)) ? LEGACY : [];
  const unknown = cards.some((c) => (c.status as string) === "unknown");
  const warn = cards.filter((c) => c.status === "warn").length;
  const off = cards.filter((c) => c.status === "off").length;
  const refresh = () => { load(); void loadOps(); };
  return (
    <div className="ah">
      <section className="ah-card">
        <div className="ah-staff-head">
          <h3>🤖 الموظفين النهارده</h3>
          <button className="ah-refresh" onClick={refresh} aria-label="تحديث">↻</button>
        </div>
        {err && <div className="error small">{err} <button className="link-btn" onClick={refresh}>جرّب تاني ↻</button></div>}
        {!ops && !err && <p className="muted small">بنحمّل…</p>}
        {ops && !ops.staff?.length && <p className="muted small">مقدرناش نجيب تقرير كل موظف (السيرفر على نسخة قديمة أو فيه مشكلة) — الزراير شغّالة عادي.</p>}
        {cards.length > 0 && !unknown && (
          <p className={`ah-sum ${warn ? "warn" : "ok"}`}>
            {warn ? `⚠️ ${warn} ${warn === 1 ? "محتاج" : "محتاجين"} منك حاجة — مكتوب تحت كل واحد يعمل إيه.` : "✅ كل الموظفين شغّالين."}
            {off ? ` · ⏸️ ${off} متوقف بإيدك` : ""}
          </p>
        )}
        {o && o.adminTelegram === 0 && (
          <div className="ah-warn">
            <b>📲 اربط تيليجرام بحسابك الإداري</b>
            <small>عشان توصلك صورة كل إيصال بزرار التفعيل، والتقرير اليومي.</small>
            <TelegramConnect />
          </div>
        )}
        {cards.length > 0 && (
          <ul className="ah-autos">
            {cards.map((c) => <StaffRow key={c.key} c={c} on={c.flag ? (o ? (o.automation[c.flag as keyof AutomationFlags] ?? true) : null) : null} disabled={!o} go={go} onSaved={refresh} />)}
          </ul>
        )}
      </section>

      <details className="ah-card ah-fold">
        <summary><h3>📜 سجل اللي عملوه آخر 24 ساعة</h3></summary>
        <AdminOpsCard data={ops} error={err} />
      </details>

      <details className="ah-card ah-fold">
        <summary><h3>📲 المربوطين بتيليجرام</h3></summary>
        <AdminTelegramCard />
      </details>

      <NotifyCard go={go} />

      <details className="ah-card ah-fold" open>
        <summary><h3>📈 صحة التحليلات</h3></summary>
        <AnalysisHealthCard />
      </details>

      <details className="ah-card ah-fold">
        <summary><h3>⚡ سعة الذكاء الاصطناعي</h3></summary>
        <AiCapacityCard />
      </details>

      {!!o?.jobs.length && (
        <details className="ah-card ah-fold">
          <summary><h3>🧪 آخر التحليلات اللي ماكملتش ({o.jobs.length})</h3></summary>
          <ul className="ah-jobs">
            {o.jobs.map((j) => (
              <li key={j.id}><span className={`st ${j.status}`}>{{ running: "شغّال", failed: "فشل ورجع الرصيد", refunded: "وقع ورجع الرصيد تلقائي" }[j.status] ?? j.status}</span><small dir="ltr">{new Date(j.created_at).toLocaleString("ar-EG", { dateStyle: "short", timeStyle: "short" })}</small>{j.error && <code dir="ltr">{j.error.slice(0, 140)}</code>}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/** «📈 النمو» — where students come from, where they stop, what to fix. */
export function AdminGrowth({ go }: { go: (s: AdminSection) => void }) {
  return <div className="ah"><AdminInsightsCard go={go} /></div>;
}

/** «📨 الإشعارات» — test both channels on yourself in one tap, and reach every student. */
function NotifyCard({ go }: { go: (s: AdminSection) => void }) {
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState<NotifyTest | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const tgText = r && ({
    sent: "✅ اتبعتت — بُص على تيليجرام",
    not_linked: "⚠️ حسابك مش مربوط بتيليجرام — اربطه من «🤖 الموظفين النهارده» فوق",
    not_configured: "⚠️ البوت مش متضبط على السيرفر (TELEGRAM_BOT_TOKEN)",
    failed: `❌ ماتبعتتش — ${adminErrorText(r.telegram.error ?? "")}`,
  } as const)[r.telegram.status];
  return (
    <section className="ah-card ah-notify">
      <h3>📨 الإشعارات</h3>
      <p className="muted small" style={{ marginTop: -4 }}>كل دفع وتفعيل ورسالة دعم بيوصلك إنت والطالب على الإيميل وتيليجرام مع بعض. جرّب دلوقتي إنها شغّالة:</p>
      <div className="row wrap" style={{ gap: 8 }}>
        <button className="btn primary" disabled={busy} onClick={async () => {
          setBusy(true); setErr(null); setR(null);
          try { setR(await adminApi.testNotify()); } catch (e) { setErr(adminErrorText(e)); } finally { setBusy(false); }
        }}>{busy ? "…" : "🔔 ابعت تجربة لنفسي (إيميل + تيليجرام)"}</button>
        <button className="btn" onClick={() => go("reach")}>📣 ابعت إعلان لكل الطلاب</button>
      </div>
      {err && <div className="error small">{err}</div>}
      {r && (
        <ul className="ah-test">
          <li className={r.email.ok && r.email.configured ? "ok" : "bad"}>
            <b>✉️ الإيميل:</b>{" "}
            {!r.email.to ? "حسابك مالوش إيميل" : !r.email.configured ? "⚠️ السيرفر مش شايف RESEND_API_KEY — اتأكد إنه متحط في Production وبعدين اعمل Redeploy" : r.email.ok ? <>✅ اتبعت لـ <span dir="ltr">{r.email.to}</span> — بُص على الـ Inbox (والـ Spam)</> : <>❌ خدمة الإيميل (Resend) رفضت الرسالة — اتأكد من المفتاح والدومين. <details><summary className="tiny muted">التفاصيل</summary><code dir="ltr">{r.email.error ?? "?"}</code></details></>}
            {r.email.from && <small className="muted" dir="ltr"> · from: {r.email.from}</small>}
          </li>
          <li className={r.telegram.status === "sent" ? "ok" : "bad"}><b>✈️ تيليجرام:</b> {tgText}</li>
        </ul>
      )}
    </section>
  );
}

function Kpi({ icon, label, value, sub, tone, loading }: { icon: string; label: string; value?: number | string; sub?: string; tone?: "money"; loading?: boolean }) {
  return (
    <div className={`ah-kpi ${tone ?? ""}`}>
      <span aria-hidden>{icon}</span>
      <b>{value ?? (loading ? "…" : "—")}</b>
      <small>{label}</small>
      {sub && <em>{sub}</em>}
    </div>
  );
}

/** «فين الطلاب بيحوّلوا» — Vodafone Cash / InstaPay, changed here any time (no redeploy). */
export function PaymentNumbers() {
  const fallback = { vodafone_cash: PAY_VODAFONE_CASH, instapay: PAY_INSTAPAY };
  const [v, setV] = useState<PaySettings | null>(null);
  const [saved, setSaved] = useState<PaySettings | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void paySettings(fallback).then((x) => { setV(x); setSaved(x); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!v) return null;
  const vfOk = !v.vodafone_cash.trim() || !!normalizeEgyptPhone(v.vodafone_cash);
  const dirty = JSON.stringify(v) !== JSON.stringify(saved);
  return (
    <section className="ah-card ah-pay">
      <h3>📱 أرقام الدفع اللي الطلاب بيحوّلوا عليها</h3>
      <div className="ah-pay-grid">
        <label className="field">
          <span>🔴 فودافون كاش</span>
          <input className="input" dir="ltr" inputMode="tel" placeholder="01xxxxxxxxx" value={v.vodafone_cash} onChange={(e) => setV({ ...v, vodafone_cash: e.target.value.replace(/[^\d+ ]/g, "").slice(0, 16) })} />
          {!vfOk && <small className="error">الرقم ده مش رقم موبايل مصري صحيح</small>}
        </label>
        <label className="field">
          <span>🟣 InstaPay (اختياري)</span>
          <input className="input" dir="ltr" placeholder="name@instapay" value={v.instapay} onChange={(e) => setV({ ...v, instapay: e.target.value.slice(0, 80) })} />
        </label>
      </div>
      <div className="row wrap" style={{ gap: 10, alignItems: "center" }}>
        <button className="btn primary" disabled={!dirty || !vfOk || busy} onClick={async () => {
          setBusy(true);
          setMsg(null);
          try {
            const clean = { vodafone_cash: v.vodafone_cash.trim() ? normalizeEgyptPhone(v.vodafone_cash)!.replace(/^\+?20/, "0") : "", instapay: v.instapay.trim() };
            await admin.savePaySettings(clean);
            setV(clean);
            setSaved(clean);
            setMsg({ ok: true, text: "✅ اتحفظ — صفحة «اشترك» بقت بتعرض الرقم الجديد على طول." });
          } catch (e) {
            setMsg({ ok: false, text: /app_settings|relation|does not exist/i.test((e as Error).message) ? "شغّل ملف قاعدة البيانات 0025 في Supabase الأول." : adminErrorText(e) });
          } finally { setBusy(false); }
        }}>{busy ? "…" : "احفظ"}</button>
        {saved?.vodafone_cash ? <span className="small muted">الطلاب شايفين دلوقتي: <b dir="ltr">{saved.vodafone_cash}</b></span> : <span className="small error">⚠️ مفيش رقم — الطلاب مش هيعرفوا يحوّلوا على فين</span>}
      </div>
      {msg && <div className={msg.ok ? "banner small" : "error small"}>{msg.text}</div>}
    </section>
  );
}
