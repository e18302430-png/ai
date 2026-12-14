import { useEffect, useState } from "react";
import { adminApi, type AdminInsights } from "../lib/api";
import type { AdminSection } from "../screens/AdminHome";
import { adminErrorText } from "../lib/adminText";
import { funnelSteps } from "../lib/adminPulse";
import { FIRST_CHOICES } from "../lib/firstAsk";

/** Ch.35: the features that report «فتح ← بدأ ← خلّص». */
const FEATURE_LABEL: Record<string, string> = {
  session: "🎯 جلسة ١٠ دقايق", qbank: "📝 بنك الأسئلة", tutor: "💬 اسأل توقّع", cards: "🃏 الكروت",
  studio: "🎙️ استوديو المحاضرة", scan: "📸 صوّرها وخلاص", nextstep: "👉 خطوتك الجاية", mock: "⏱️ الامتحان التجريبي",
};
const FIRST_LABEL: Record<string, string> = Object.fromEntries(FIRST_CHOICES.map((c) => [c.id, c.label]));
import "./admin-insights.css";

export const PAGE: Record<string, string> = {
  ask: "بيسأل المدرّس", signin_open: "فتح شاشة التسجيل", reading: "بيقرا ملخص", suggestions: "الاقتراحات", loading: "بيفتح التطبيق",
  landing: "صفحة البداية (مش مسجل)", home: "الرئيسية", result: "صفحة المادة", processing: "بيحلل", ready: "التحليل جاهز", plan: "الخطة",
  progress: "التقدم", settings: "الإعدادات", support: "الدعم", tools: "الأدوات", learn: "ذاكر من غير رفع", lectures: "المحاضرات", bank: "مكتبة المادة",
  schedule: "الجدول", checkout: "الدفع", admin: "الإدارة", need_profile: "بيكمّل التسجيل", suspended: "حساب موقوف", new: "تحليل جديد",
  room: "أوضة الدفعة", pwa_open: "📲 فتح من أيقونة الشاشة", pwa_installed: "📲 نزّل التطبيق على الشاشة",
  inapp_banner: "🌐 شاف رسالة «افتح في المتصفح»", inapp_escape: "👆 داس «افتح في Chrome»", inapp_escape_chrome: "👆 داس Chrome (آيفون)", inapp_escape_safari: "👆 داس Safari (آيفون)",
  inapp_movie: "📽️ الزرار مانفعش فشاف الشرح (آيفون)", inapp_copy: "📋 نسخ اللينك", inapp_arrived: "✅ وصل للمتصفح",
};
export const DEVICE: Record<string, string> = { mobile: "📱 موبايل (متصفح)", desktop: "💻 كمبيوتر", app: "🤖 تطبيق أندرويد", pwa: "📲 من أيقونة الشاشة", inapp_instagram: "📸 من جوه إنستجرام", inapp_facebook: "📘 من جوه فيسبوك", inapp_tiktok: "🎵 من جوه تيك توك", inapp_snapchat: "👻 من جوه سناب", inapp_webview: "🧩 متصفح جوه تطبيق" };
const TICKET: Record<string, string> = { bug: "🐞 مشكلة في الموقع", payment: "💰 الدفع", analysis: "🔮 التحليل", content_report: "🚩 بلاغ عن محتوى", suggestion: "💡 اقتراح", other: "💬 تاني" };
const when = (iso: string) => new Date(iso).toLocaleString("ar-EG", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const span = (ms: number) => {
  const m = Math.max(1, Math.round(ms / 60_000));
  return m < 60 ? `${m} دقيقة` : m < 48 * 60 ? `${Math.round(m / 60)} ساعة` : `${Math.round(m / 1440)} يوم`;
};
type Problem = AdminInsights["problems"][number];
/** One problem with its whole life: when it started, when the current wave began, when it ended and how long it lasted. */
function ProblemRow({ p }: { p: Problem }) {
  const solved = p.state === "solved";
  const icon = solved ? "🟢" : p.state === "back" ? "🔁" : p.tone === "bad" ? "🔴" : p.tone === "warn" ? "🟠" : "⚪";
  const first = p.first ?? p.last;
  return (
    <li data-tone={solved ? "info" : p.tone} data-state={p.state}>
      <div className="ai-p-top">
        <b>{icon} {p.ar}{p.state === "back" && <em className="ai-back">رجعت تاني</em>}</b>
        <span>{p.students} {p.students === 1 ? "طالب" : "طلاب"} · {p.count} مرة</span>
      </div>
      <div className="ai-life">
        <span>🕐 وقعت: <b>{when(first)}</b></span>
        {p.state === "back" && p.since && <span>🔁 رجعت: <b>{when(p.since)}</b></span>}
        {solved
          ? <span>✅ آخر مرة: <b>{when(p.solvedAt ?? p.last)}</b> · استمرت <b>{span(new Date(p.solvedAt ?? p.last).getTime() - new Date(first).getTime())}</b>{p.fixed ? " · اتصلّحت في النسخة الحالية" : " · ماتكررتش من 48 ساعة"}</span>
          : <span>⏳ شغالة بقالها <b>{span(Date.now() - new Date(p.since ?? first).getTime())}</b> · آخر مرة {ago(p.last)}</span>}
      </div>
      {!solved && <small className="ai-fix">👈 {p.fix}</small>}
      {!solved && p.devices && p.devices.length > 0 && <small className="muted">{p.devices.map((x) => `${DEVICE[x.name] ?? x.name}: ${x.n}`).join(" · ")}</small>}
      {!solved && p.sample && <code dir="ltr">{p.sample}</code>}
    </li>
  );
}

const ago = (iso: string) => {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  return m < 60 ? `من ${Math.max(1, m)} دقيقة` : m < 1440 ? `من ${Math.round(m / 60)} ساعة` : `من ${Math.round(m / 1440)} يوم`;
};
const pct = (a: number, b: number) => (b > 0 ? Math.max(0, Math.min(100, Math.round((a / b) * 100))) : 0);

/** «📈 الزيارات ومشاكل الطلاب» — who comes, who signs up and analyses, and what goes wrong for them. */
export function AdminInsightsCard({ go }: { go: (s: AdminSection) => void }) {
  const [days, setDays] = useState(14);
  const [d, setD] = useState<AdminInsights | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    const load = () => adminApi.insights(days).then((x) => { if (live) { setD(x); setErr(null); } }).catch((e) => live && setErr(adminErrorText(e)));
    void load();
    const t = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 60_000);
    return () => { live = false; clearInterval(t); };
  }, [days]);

  const max = Math.max(1, ...(d?.days.map((x) => x.visitors) ?? [1]));
  const h = hover !== null ? d?.days[hover] : null;
  return (
    <section className="ah-card ai">
      <div className="ai-head">
        <h3>📈 الزيارات والطلاب</h3>
        <div className="ai-range" role="tablist" aria-label="الفترة">
          {[7, 14, 30].map((n) => <button key={n} role="tab" aria-selected={days === n} onClick={() => setDays(n)}>{n} يوم</button>)}
        </div>
      </div>
      {err && <p className="error small">{err}</p>}
      {d && !d.ready && <p className="ai-setup">⚙️ عشان الزيارات والمشاكل تتسجل: شغّل ملف <b>0026_app_events.sql</b> في Supabase ← SQL Editor (مرة واحدة). أرقام التسجيل والتحليل شغالة من دلوقتي.</p>}
      {!d ? (err ? <p className="muted small">مفيش أرقام دلوقتي — هنحاول تاني لوحدنا كل دقيقة.</p> : <p className="muted small">بنحمّل…</p>) : (
        <>
          <div className="ai-tiles">
            {/* Without 0026 nothing is recorded: «—», not a «0» that looks like no one came. */}
            <div className="ai-tile"><b>{d.ready ? d.today.visitors : "—"}</b><small>👀 زوار النهارده</small></div>
            <div className="ai-tile"><b>{d.ready ? d.today.signedIn : "—"}</b><small>🔑 طلاب دخلوا النهارده</small></div>
            <div className="ai-tile"><b>{d.ready ? d.range.visitors : "—"}</b><small>👥 زوار آخر {days} يوم</small></div>
          </div>

          {/* Ch.19 «أول قيمة»: how fast a new student gets a real result, and what bothers them most. */}
          {d.firstValue && d.firstValue.newcomers > 0 && (
            <div className="card stack" style={{ gap: 6 }}>
              <h4 className="ai-h">⏱️ أول قيمة حقيقية <small>من التسجيل لأول تحليل — آخر {days} يوم</small></h4>
              <p className="small" style={{ margin: 0 }}>
                {d.firstValue.reached} من {d.firstValue.newcomers} طالب جديد وصلوا لأول نتيجة
                {d.firstValue.medianMin !== null ? ` · نص الطلاب في ${d.firstValue.medianMin} دقيقة أو أقل` : ""}
                {` · ${d.firstValue.within10} في أول ١٠ دقايق`}
              </p>
              {d.firstValue.choices.length > 0 && (
                <p className="small muted" style={{ margin: 0 }}>
                  «إيه أكتر حاجة مضايقاك؟» ({d.firstValue.asked} شافوا السؤال): {d.firstValue.choices.map((c) => `${FIRST_LABEL[c.id] ?? c.id} ${c.n}`).join(" · ")}
                </p>
              )}
            </div>
          )}

          {/* Ch.35 «🧭 كل ميزة لوحدها»: where students drop inside each tool. */}
          {d.features && d.features.length > 0 && (
            <div className="card stack" style={{ gap: 6 }}>
              <h4 className="ai-h">🧭 كل ميزة: فتحوها ← بدأوا ← كمّلوا <small>طلاب مختلفين — آخر {days} يوم</small></h4>
              <table className="ai-ftable">
                <thead><tr><th>الميزة</th><th>فتحوها</th><th>بدأوا</th><th>كمّلوا</th></tr></thead>
                <tbody>
                  {d.features.map((f) => (
                    <tr key={f.id}>
                      <td>{FEATURE_LABEL[f.id] ?? f.id}</td>
                      <td>{f.open}</td>
                      <td>{f.start} <small className="muted">({f.open ? `${pct(f.start, f.open)}%` : "—"})</small></td>
                      <td>{f.done} <small className="muted">({f.open ? `${pct(f.done, f.open)}%` : "—"})</small></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="small muted" style={{ margin: 0 }}>أقل نسبة في «بدأوا» = الشاشة نفسها محيّرة. أقل نسبة في «كمّلوا» = الميزة طويلة أو بتقع في النص.</p>
            </div>
          )}

          {/* Funnel: visitors → opened sign-in → sign-ups → analysed → paid, all over the same period */}
          {(() => {
            const { steps, empty, leak } = funnelSteps(d);
            const f = d.funnel;
            if (empty) return <p className="ah-clear" style={{ background: "var(--sunk)" }}>📭 لسه مفيش زيارات ولا تسجيلات في آخر {days} يوم — أول ما طلاب يدخلوا هتشوف هنا رحلتهم من الزيارة للدفع.</p>;
            return (
              <>
                <h4 className="ai-h">🧭 من زيارة لدفع <small>{!d.ready ? "الزيارات مش بتتسجل لسه — دي الخطوات اللي في قاعدة البيانات بس" : f?.cohort ? "كل خطوة بعد «سجّلوا» = من اللي سجّلوا في الفترة دي بس" : `آخر ${days} يوم`}</small></h4>
                <div className="ai-funnel" aria-label="من زيارة لدفع">
                  {steps.map((x, i) => (
                    <div key={x.k} className="ai-step">
                      <span>{x.k}</span>
                      <b>{x.n}</b>
                      {i > 0 && <small>{x.pct === null ? "—" : `${x.pct}% من اللي قبلهم`}</small>}
                    </div>
                  ))}
                </div>
                {leak && <p className="ai-leak">🚪 أكبر نقطة بيمشوا عندها: بين «{leak.from}» و«{leak.to}» — {leak.lost} وقفوا هنا ({leak.pct}%).</p>}
                {d.ready && f?.returned !== undefined && f.signups > 0 && <p className="ai-side">🔁 <b>{f.returned}</b> رجعوا يوم تاني ({pct(f.returned, f.signups)}% من اللي سجّلوا)</p>}
                {f?.since && d.range.visits > 0 && <p className="muted tiny" style={{ margin: "4px 0 0" }}>محسوب من {new Date(f.since).toLocaleDateString("ar-EG", { day: "numeric", month: "long" })} علشان الأرقام تبقى مقارنة صح.</p>}
              </>
            );
          })()}

          {/* Visitors per day — one series, hover for the day's numbers */}
          {d.ready && <div className="ai-chart-wrap">
            <div className="ai-tip" aria-live="polite">{h ? <>📅 <b>{h.day.slice(5)}</b> · {h.visitors} زائر · {h.visits} زيارة · {h.signups} تسجيل · {h.analyses} تحليل</> : <span className="muted">عدد الزوار كل يوم — حط صباعك على أي يوم</span>}</div>
            <div className="ai-chart" role="img" aria-label={`الزوار في آخر ${days} يوم`} onMouseLeave={() => setHover(null)}>
              {d.days.map((x, i) => (
                <button key={x.day} type="button" className={hover === i ? "on" : ""} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onClick={() => setHover(i)} aria-label={`${x.day}: ${x.visitors} زائر، ${x.signups} تسجيل`}>
                  <i style={{ height: `${Math.max(2, (x.visitors / max) * 100)}%` }} />
                </button>
              ))}
            </div>
            <div className="ai-axis"><span>{d.days[0]?.day.slice(5)}</span><span>النهارده</span></div>
          </div>}

          {(() => {
            // A broken sign-in on one device must not hide inside the folded details.
            const rate = (g: { opened: number; done: number }) => (g.opened ? Math.round((g.done / g.opened) * 100) : 0);
            const best = Math.max(0, ...(d.logins ?? []).filter((g) => g.opened >= 5).map(rate));
            const weak = d.logins?.find((g) => g.opened >= 8 && best - rate(g) >= 25);
            return weak ? <div className="banner warn small">⚠️ الدخول من «{DEVICE[weak.device] ?? weak.device}» أقل بكتير ({rate(weak)}% مقابل {best}%) — تفاصيل تحت في «🔍 تفاصيل».</div> : null;
          })()}
          <details className="ai-more">
          <summary>🔍 تفاصيل: الصفحات · الأجهزة · التجربة · الدخول</summary>
          <div className="ai-split">
            <div>
              <h4>📍 بيدخلوا فين</h4>
              {d.pages.length ? <ul className="ai-bars">{d.pages.map((p) => <li key={p.name}><span>{PAGE[p.name] ?? p.name}</span><b>{p.n}</b><i style={{ width: `${pct(p.n, d.pages[0].n)}%` }} /></li>)}</ul> : <p className="muted small">لسه مفيش زيارات متسجلة.</p>}
            </div>
            <div>
              <h4>📱 من إيه</h4>
              {d.devices.length ? <ul className="ai-bars">{d.devices.map((p) => <li key={p.name}><span>{DEVICE[p.name] ?? p.name}</span><b>{pct(p.n, d.range.visits)}%</b><i style={{ width: `${pct(p.n, d.range.visits)}%` }} /></li>)}</ul> : <p className="muted small">—</p>}
            </div>
          </div>

          {/* «✨ جرّب من غير تسجيل» — does seeing a real explanation first bring sign-ups? */}
          {d.trial && d.trial.shown > 0 && (
            <>
              <h4 className="ai-h">✨ جرّبوا من غير تسجيل <small>شرح درس حقيقي قبل التسجيل — وبعدين بيسجّلوا عشان يحفظوه</small></h4>
              <div className="ai-funnel">
                {[
                  { k: "👀 شافوا خانة التجربة", n: d.trial.shown },
                  { k: "✍️ كتبوا درس", n: d.trial.asked },
                  { k: "📘 وصلهم الشرح", n: d.trial.answered },
                  { k: "💾 داسوا «سجّل واحفظ»", n: d.trial.saved },
                  { k: "🔑 دخلوا بحساب", n: d.trial.signedIn },
                ].map((x, i) => <div key={x.k} className="ai-step"><span>{x.k}</span><b>{x.n}</b>{i > 0 && <small>{pct(x.n, d.trial!.shown)}% منهم</small>}</div>)}
              </div>
              {d.trial.capped > 0 && <p className="muted tiny" style={{ margin: "0 0 12px" }}>✋ {d.trial.capped} خلّصوا التجربة (مرتين في اليوم) أو الحد اليومي للموقع خلص.</p>}
            </>
          )}
          {d.otp && d.otp.sent > 0 && <p className="muted small" style={{ margin: "0 0 12px" }}>📧 كود الإيميل: اتبعت لـ {d.otp.sent} · كتبوه صح ودخلوا {d.otp.ok} ({pct(d.otp.ok, d.otp.sent)}%)</p>}

          {/* «🌐 جايين من جوه إنستجرام» — did the «open in browser» card get them out, and did they sign in? */}
          {d.escape && d.escape.banner > 0 && (
            <>
              <h4 className="ai-h">🌐 جايين من جوه إنستجرام/تيك توك <small>المتصفح اللي جوه التطبيقات ده جوجل بيرفض فيه — فبنطلب منهم يفتحوا في Chrome</small></h4>
              <div className="ai-funnel ai-esc">
                {[
                  { k: "👀 شافوا «افتح في المتصفح»", n: d.escape.banner },
                  { k: "👆 داسوا الزرار", n: d.escape.tapped },
                  { k: "✅ وصلوا للمتصفح", n: d.escape.arrived },
                  { k: "🔑 دخلوا بحساب", n: d.escape.signedIn },
                ].map((x, i) => <div key={x.k} className="ai-step"><span>{x.k}</span><b>{x.n}</b>{i > 0 && <small>{pct(x.n, d.escape!.banner)}% منهم</small>}</div>)}
              </div>
              {d.escape.movie > 0 && <p className="muted tiny" style={{ margin: "0 0 12px" }}>📽️ {d.escape.movie} على آيفون الزرار مانقلهمش لوحده، فشافوا شرح «⋯ ← Open in external browser».</p>}
            </>
          )}

          {/* «🔐 الدخول نجح لكام واحد» — by device: a broken sign-in on one platform shows up at once */}
          {d.logins && d.logins.length > 0 && (() => {
            const rate = (g: { opened: number; done: number }) => (g.opened ? Math.round((g.done / g.opened) * 100) : 0);
            const best = Math.max(...d.logins.filter((g) => g.opened >= 5).map(rate), 0);
            const weak = d.logins.find((g) => g.opened >= 8 && best - rate(g) >= 25);
            return (
              <>
                <h4 className="ai-h">🔐 الدخول نجح لكام واحد — حسب الجهاز <small>من اللي فتحوا شاشة التسجيل، كام واحد دخل فعلًا</small></h4>
                <ul className="ai-bars">
                  {d.logins.map((g) => (
                    <li key={g.device}><span>{DEVICE[g.device] ?? g.device}</span><b>{g.done} من {g.opened} · {rate(g)}%</b><i style={{ width: `${rate(g)}%`, background: weak?.device === g.device ? "var(--bad)" : undefined }} /></li>
                  ))}
                </ul>
                {weak && <div className="banner warn small">⚠️ الدخول من «{DEVICE[weak.device] ?? weak.device}» أقل بكتير ({rate(weak)}% مقابل {best}%). غالبًا فيه حاجة بايظة في التسجيل هناك. شوف «🩺 مشاكل» تحت للتفاصيل، وابعتلي.</div>}
              </>
            );
          })()}

          </details>

          {/* «🚪 ليه بيمشوا» — the students' own answers when they leave the subscribe page */}
          <h4 className="ai-h">🚪 ليه مش بيشتركوا — بكلامهم هم <small>سؤال بيظهر لما الطالب يسيب صفحة الدفع</small></h4>
          {d.exits?.length ? (
            <>
              <ul className="ai-bars">{d.exits.map((x) => <li key={x.code}><span>{x.ar}</span><b>{x.n}</b><i style={{ width: `${pct(x.n, d.exits![0].n)}%` }} /></li>)}</ul>
              {!!d.exitNotes?.length && <ul className="ai-notes">{d.exitNotes.map((n, i) => <li key={i}>«{n.text}» <small className="muted">{ago(n.at)}</small></li>)}</ul>}
            </>
          ) : <p className="muted small">لسه مفيش إجابات — أول ما طالب يسيب صفحة الدفع من غير ما يدفع، هيتسأل سؤال واحد وإجابته هتظهر هنا.</p>}

          {/* What goes wrong for students, worst first, each with what to do */}
          <h4 className="ai-h">🩺 مشاكل واجهت الطلاب <small>آخر {days} يوم — الأخطر الأول</small></h4>
          {(() => {
            const live = d.problems.filter((p) => p.state !== "solved");
            const done = d.problems.filter((p) => p.state === "solved");
            return (
              <>
                {live.length ? (
                  <ul className="ai-problems">{live.map((p) => <ProblemRow key={`${p.code}${p.fixed ? ":old" : ""}`} p={p} />)}</ul>
                ) : <p className="ah-clear">✅ مفيش مشاكل شغالة دلوقتي{done.length ? " — كل اللي حصل اتحل (تحت)" : ""}.</p>}
                {done.length > 0 && (
                  <details className="ai-solved">
                    <summary>✅ اتحلّت ({done.length}) <small className="muted">بتختفي لوحدها بعد 7 أيام</small></summary>
                    <ul className="ai-problems">{done.map((p) => <ProblemRow key={`${p.code}${p.fixed ? ":old" : ""}:s`} p={p} />)}</ul>
                  </details>
                )}
              </>
            );
          })()}

          {d.tickets.length > 0 && (
            <button type="button" className="ai-tickets" onClick={() => go("support")}>
              🎧 رسايل دعم مفتوحة: {d.tickets.map((t) => `${TICKET[t.category] ?? t.category} (${t.open})`).join(" · ")} <i>←</i>
            </button>
          )}
        </>
      )}
    </section>
  );
}
