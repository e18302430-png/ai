import { PlatformHealth } from "../ui/PlatformHealth";
import { AdminOpsCard } from "../ui/AdminOps";
import { AdminTelegramCard } from "../ui/AdminTelegram";
import { AdminInsightsCard } from "../ui/AdminInsights";
import { AdminOnlineCard } from "../ui/AdminOnline";
import { useCallback, useEffect, useState } from "react";
import { adminApi, type AdminOverview, type AutomationFlags, type NotifyTest } from "../lib/api";
import { admin, paySettings, type PaySettings } from "../lib/cloudData";
import { PAY_INSTAPAY, PAY_VODAFONE_CASH } from "../lib/config";
import { normalizeEgyptPhone } from "../lib/supabase";
import { TelegramConnect } from "../ui/TelegramConnect";
import { AiCapacityCard } from "../ui/AiCapacity";
import "./admin-home.css";

export type AdminSection = "today" | "money" | "students" | "support" | "growth" | "team" | "room" | "reach" | "content" | "safety";

const AUTOMATIONS: { key: keyof AutomationFlags; icon: string; title: string; how: string; run?: "report" | "expiry" | "sweep" | "weekly" | "ops" | "room"; runLabel?: string }[] = [
  { key: "ops_bot", icon: "🤖", title: "موظف توقّع: بيحل مشاكل الطلاب لوحده", how: "أول ما طالب يقابل مشكلة (تحليل فشل، ملف مش مقروء، رفع اتقطع…) بيبعتله الحل على تيليجرام في ثواني، بيرد على رسايل الدعم رد مبدئي، بيرجّع رصيد أي تحليل علّق خلال دقايق، بيفكّرك بأي دفع مستني، وبينبهك 🚨 لو نفس المشكلة حصلت لطلاب كتير. عمره ما بيوافق على دفع لوحده.", run: "ops", runLabel: "افحص دلوقتي" },
  { key: "room_daily", icon: "🌅", title: "سؤال اليوم في أوضة كل دفعة + ملخص الأسبوع", how: "كل يوم توقّع بينزّل سؤال في كل أوضة فيها طلاب من المواضيع المتوقعة في موادهم، وكل أسبوع بيلخّص أكتر حاجات الدفعة اتلخبطت فيها.", run: "room", runLabel: "نزّل سؤال النهارده" },
  { key: "admin_payment_alerts", icon: "💰", title: "إشعار فوري بأي دفع جديد", how: "أول ما طالب يبعت سكرين شوت التحويل، توصلك الصورة نفسها على تيليجرام وتحتها زرارين: ✅ فعّل · ❌ ارفض. الطالب بيتفعّل ويتبلّغ لوحده." },
  { key: "daily_admin_report", icon: "📊", title: "تقرير يومي على تيليجرام", how: "كل يوم: الطلاب الجداد، التحليلات، الفلوس، واللي مستنيك.", run: "report", runLabel: "ابعت التقرير دلوقتي" },
  { key: "weekly_digest", icon: "📊", title: "ملخص أسبوعي للطلاب (كل جمعة)", how: "كل جمعة الصبح كل طالب مربوط بتيليجرام بيوصله: درجته المتوقعة في كل مادة، فاضله كام لهدفه، وأغلى درس يذاكره الأسبوع الجاي.", run: "weekly", runLabel: "ابعته دلوقتي" },
  { key: "expiry_reminders", icon: "⏳", title: "تذكير التجديد قبل الانتهاء", how: "قبل ما اشتراك أي طالب يخلص بـ 3 أيام، بيوصله تذكير لطيف على تيليجرام.", run: "expiry", runLabel: "شغّله دلوقتي" },
  { key: "auto_refund_stuck", icon: "↩️", title: "رجّع الرصيد لوحده لو تحليل وقع", how: "أي تحليل وقف في النص (السيرفر اتقفل) بيرجع رصيده للطالب تلقائي.", run: "sweep", runLabel: "افحص دلوقتي" },
];

function useOverview() {
  const [o, setO] = useState<AdminOverview | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(() => {
    adminApi.overview().then((x) => { setO(x); setErr(null); }).catch((e: Error) => setErr(e.message));
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 60_000); // live-ish without hammering
    return () => clearInterval(t);
  }, [load]);
  return { o, err, load };
}

/**
 * «🏠 النهارده» — one screen, one question: «إيه اللي مستنيني؟». Today's numbers, the transfers to check
 * (screenshot inline, one tap), who's online. Everything that runs by itself lives in «🤖 الموظفين».
 */
export function AdminToday({ go, pending }: { go: (s: AdminSection) => void; pending?: React.ReactNode }) {
  const { o, err, load } = useOverview();
  const s = o?.stats;
  const todo = s ? [
    s.pending ? { icon: "💰", text: `${s.pending} دفع مستني تأكيدك — الإيصالات تحت 👇`, go: "money" as const, hot: true } : null,
    s.openTickets ? { icon: "🎧", text: `${s.openTickets} رسالة دعم مفتوحة`, go: "support" as const, hot: true } : null,
    o && o.adminTelegram === 0 ? { icon: "📲", text: "اربط تيليجرام بحسابك عشان الإيصالات توصلك على موبايلك", go: "team" as const, hot: false } : null,
    s.refundedToday ? { icon: "↩️", text: `${s.refundedToday} تحليل وقع النهارده ورجّعنا رصيده لوحده`, go: "team" as const, hot: false } : null,
  ].filter((x): x is NonNullable<typeof x> => !!x) : [];
  const hot = todo.filter((t) => t.hot).length;

  return (
    <div className="ah">
      <PlatformHealth />
      <section className={`ah-hero ${hot ? "busy" : "calm"}`}>
        <div>
          <span className="ah-kicker">{new Date().toLocaleDateString("ar-EG", { weekday: "long", day: "numeric", month: "long" })} · بتتحدّث لوحدها</span>
          <h2>{!o ? "بنجهّز يومك…" : hot ? `فيه ${hot} ${hot === 1 ? "حاجة مستنياك" : "حاجات مستنياك"} 👇` : "مفيش حاجة مستنياك — كل حاجة ماشية لوحدها ✨"}</h2>
        </div>
        <button className="ah-refresh" onClick={load} aria-label="تحديث">↻</button>
      </section>
      <AiCapacityCard compact />
      {err && <div className="error small">{err.includes("migration") ? "شغّل ملف قاعدة البيانات 0025 في Supabase عشان الأرقام والأوتوماتيك يشتغلوا." : err}</div>}

      {o && !s && <div className="error small">مقدرناش نحسب الأرقام دلوقتي{o.statsError ? ` (${o.statsError})` : ""}. <button className="btn ghost" onClick={load}>جرّب تاني ↻</button></div>}
      {s?.errors?.length ? <div className="error small">فيه أرقام ماتحسبتش صح: {s.errors.join(" · ")}</div> : null}
      <div className="ah-kpis">
        <Kpi icon="💵" label="إيراد الشهر" value={s ? `${s.revenueMonth.toLocaleString("en-US")} ج` : undefined} sub={s ? `النهارده ${s.revenueToday.toLocaleString("en-US")} ج` : ""} tone="money" />
        <Kpi icon="⭐" label="مشتركين دلوقتي" value={s?.paidNow} sub={s && s.students ? `${Math.round((s.paidNow / s.students) * 100)}% من الطلاب` : ""} />
        <Kpi icon="👥" label="الطلاب" value={s?.students} sub={s ? `+${s.newToday} النهارده` : ""} />
        <Kpi icon="🔮" label="تحليلات النهارده" value={s?.analysesToday} />
      </div>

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

      <AdminOnlineCard />
    </div>
  );
}

/** «🤖 الموظفين والأوتوماتيك» — the employees' work, the switches, Telegram and notification checks. */
export function AdminTeam({ go }: { go: (s: AdminSection) => void }) {
  const { o, load } = useOverview();
  return (
    <div className="ah">
      <AdminOpsCard />

      <section className="ah-card">
        <h3>⚙️ الأوتوماتيك</h3>
        <p className="muted small" style={{ marginTop: -4 }}>شغّل اللي عايزه — والمنصة تشتغل لوحدها وإنت بتوصلك النتيجة بس.</p>
        {o && o.adminTelegram === 0 && (
          <div className="ah-warn">
            <b>📲 اربط تيليجرام بحسابك الإداري</b>
            <small>عشان توصلك صورة كل إيصال بزرار التفعيل، والتقرير اليومي.</small>
            <TelegramConnect />
          </div>
        )}
        <ul className="ah-autos">
          {AUTOMATIONS.map((a) => <AutoRow key={a.key} a={a} on={o?.automation[a.key] ?? true} disabled={!o} onSaved={load} />)}
        </ul>
      </section>

      <AdminTelegramCard />

      <NotifyCard go={go} />

      {!!o?.jobs.length && (
        <details className="ah-card">
          <summary><h3 style={{ display: "inline" }}>🧪 آخر التحليلات اللي ماكملتش ({o.jobs.length})</h3></summary>
          <ul className="ah-jobs">
            {o.jobs.map((j) => (
              <li key={j.id}><span className={`st ${j.status}`}>{{ running: "شغّال", failed: "فشل ورجع الرصيد", refunded: "وقع ورجع الرصيد تلقائي" }[j.status] ?? j.status}</span><small dir="ltr">{new Date(j.created_at).toLocaleString("ar-EG", { dateStyle: "short", timeStyle: "short" })}</small>{j.error && <code dir="ltr">{j.error}</code>}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/** «📈 النمو» — where students come from, where they stop, what to fix. */
export function AdminGrowth({ go }: { go: (s: AdminSection) => void }) {
  return <div className="ah"><AiCapacityCard /><AdminInsightsCard go={go} /></div>;
}

/** «📨 الإشعارات» — test both channels on yourself in one tap, and reach every student. */
function NotifyCard({ go }: { go: (s: AdminSection) => void }) {
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState<NotifyTest | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const tgText = r && ({
    sent: "✅ اتبعتت — بُص على تيليجرام",
    not_linked: "⚠️ حسابك مش مربوط بتيليجرام — اربطه من «⚙️ الأوتوماتيك» تحت",
    not_configured: "⚠️ البوت مش متضبط على السيرفر (TELEGRAM_BOT_TOKEN)",
    failed: `❌ ماتبعتتش: ${r.telegram.error ?? ""}`,
  } as const)[r.telegram.status];
  return (
    <section className="ah-card ah-notify">
      <h3>📨 الإشعارات</h3>
      <p className="muted small" style={{ marginTop: -4 }}>كل دفع وتفعيل ورسالة دعم بيوصلك إنت والطالب على الإيميل وتيليجرام مع بعض. جرّب دلوقتي إنها شغّالة:</p>
      <div className="row wrap" style={{ gap: 8 }}>
        <button className="btn primary" disabled={busy} onClick={async () => {
          setBusy(true); setErr(null); setR(null);
          try { setR(await adminApi.testNotify()); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
        }}>{busy ? "…" : "🔔 ابعت تجربة لنفسي (إيميل + تيليجرام)"}</button>
        <button className="btn" onClick={() => go("reach")}>📣 ابعت إعلان لكل الطلاب</button>
      </div>
      {err && <div className="error small">{err}</div>}
      {r && (
        <ul className="ah-test">
          <li className={r.email.ok && r.email.configured ? "ok" : "bad"}>
            <b>✉️ الإيميل:</b>{" "}
            {!r.email.to ? "حسابك مالوش إيميل" : !r.email.configured ? "⚠️ السيرفر مش شايف RESEND_API_KEY — اتأكد إنه متحط في Production وبعدين اعمل Redeploy" : r.email.ok ? <>✅ اتبعت لـ <span dir="ltr">{r.email.to}</span> — بُص على الـ Inbox (والـ Spam)</> : <>❌ Resend رفض: <code dir="ltr">{r.email.error ?? "?"}</code></>}
            {r.email.from && <small className="muted" dir="ltr"> · from: {r.email.from}</small>}
          </li>
          <li className={r.telegram.status === "sent" ? "ok" : "bad"}><b>✈️ تيليجرام:</b> {tgText}</li>
        </ul>
      )}
    </section>
  );
}

function Kpi({ icon, label, value, sub, tone }: { icon: string; label: string; value?: number | string; sub?: string; tone?: "money" }) {
  return (
    <div className={`ah-kpi ${tone ?? ""}`}>
      <span aria-hidden>{icon}</span>
      <b>{value ?? "…"}</b>
      <small>{label}</small>
      {sub && <em>{sub}</em>}
    </div>
  );
}

function AutoRow({ a, on, disabled, onSaved }: { a: (typeof AUTOMATIONS)[number]; on: boolean; disabled: boolean; onSaved: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <li className={on ? "on" : ""}>
      <span className="ah-ai" aria-hidden>{a.icon}</span>
      <div>
        <b>{a.title}</b>
        <small>{a.how}</small>
        {a.run && on && (
          <button className="link-btn small" disabled={busy} onClick={async () => {
            setBusy(true);
            try {
              const r = await adminApi.runAutomation(a.run!);
              setMsg(a.run === "sweep" ? `✓ رجّعنا ${r.refunded ?? 0} · اكتمل ${r.done ?? 0}` : a.run === "ops" ? (r.ran ? `✓ فحص: رجّع ${r.refunded ?? 0} · دفع مستني ${r.payments ?? 0} · تنبيهات ${r.alerts ?? 0}` : "✓ اتفحص من أقل من 5 دقايق") : `✓ اتبعت ${r.sent ?? 0}`);
            } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
          }}>{busy ? "…" : a.runLabel}</button>
        )}
        {msg && <span className="tiny muted"> {msg}</span>}
      </div>
      <button role="switch" aria-checked={on} aria-label={a.title} className="ah-switch" disabled={disabled || busy} onClick={async () => {
        setBusy(true);
        try { await adminApi.saveAutomation({ [a.key]: !on }); onSaved(); } catch (e) { setMsg((e as Error).message.includes("migration") ? "شغّل ملف 0025 الأول" : (e as Error).message); } finally { setBusy(false); }
      }}><i /></button>
    </li>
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
            setMsg({ ok: false, text: /app_settings|relation|does not exist/i.test((e as Error).message) ? "شغّل ملف قاعدة البيانات 0025 في Supabase الأول." : (e as Error).message });
          } finally { setBusy(false); }
        }}>{busy ? "…" : "احفظ"}</button>
        {saved?.vodafone_cash ? <span className="small muted">الطلاب شايفين دلوقتي: <b dir="ltr">{saved.vodafone_cash}</b></span> : <span className="small error">⚠️ مفيش رقم — الطلاب مش هيعرفوا يحوّلوا على فين</span>}
      </div>
      {msg && <div className={msg.ok ? "banner small" : "error small"}>{msg.text}</div>}
    </section>
  );
}
