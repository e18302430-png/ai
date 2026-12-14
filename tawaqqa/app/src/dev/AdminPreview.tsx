/**
 * DEV-ONLY admin screenshots with realistic mock data (no server, no Supabase): the real AdminToday / AdminTeam /
 * AdminGrowth components, with `fetch` answered from here.
 *   #preview=admin&tab=today|team|growth&state=full|zero|missing|error
 *  - full: a normal busy day · zero: a brand-new platform · missing: migrations 0026/0030/0032/0035 not run
 *    (the server answers ready:false / null numbers) · error: every admin request fails with 500.
 */
import { useState } from "react";
import { AdminGrowth, AdminTeam, AdminToday, type AdminSection } from "../screens/AdminHome";

type State = "full" | "zero" | "missing" | "error";
const NOW = Date.now();
const iso = (minAgo: number) => new Date(NOW - minAgo * 60_000).toISOString();
const day = (dAgo: number) => new Date(NOW - dAgo * 86_400_000).toISOString().slice(0, 10);

function overview(s: State) {
  const automation = { admin_payment_alerts: true, daily_admin_report: true, expiry_reminders: true, auto_refund_stuck: true, weekly_digest: true, ops_bot: true, room_daily: false };
  if (s === "zero") return { stats: { day: day(0), students: 0, newToday: 0, paidNow: 0, analysesToday: 0, pending: 0, openTickets: 0, tgLinked: 0, revenueMonth: 0, revenueToday: 0, refundedToday: 0, paidToday: 0, visitorsToday: 0, problemsToday: { kinds: 0, students: 0, top: null } }, statsError: null, automation, adminTelegram: 0, jobs: [] };
  if (s === "missing") return { stats: { day: day(0), students: 312, newToday: 7, paidNow: 41, analysesToday: 23, pending: 2, openTickets: 1, tgLinked: null, revenueMonth: 6150, revenueToday: 300, refundedToday: 0, paidToday: 1, visitorsToday: null, problemsToday: null, errors: ["المربوطين بتيليجرام", "زوار النهارده"] }, statsError: null, automation, adminTelegram: 0, jobs: [] };
  return {
    stats: { day: day(0), students: 1284, newToday: 37, paidNow: 196, analysesToday: 148, pending: 3, openTickets: 2, tgLinked: 402, revenueMonth: 28450, revenueToday: 1350, refundedToday: 2, paidToday: 6, visitorsToday: 512, problemsToday: { kinds: 3, students: 7, top: "الذكاء الاصطناعي ماردش" } },
    statsError: null, automation, adminTelegram: 1,
    jobs: [
      { id: "j1", user_id: "u1", status: "refunded", error: "timeout: the analysis took longer than the 300 s function limit on a 180-page textbook upload", created_at: iso(80) },
      { id: "j2", user_id: "u2", status: "failed", error: "upstream: 503 from gemini-2.5-flash", created_at: iso(200) },
    ],
  };
}

const STAFF_FULL = [
  { key: "ops_bot", icon: "🤖", name: "موظف الدعم الفوري", flag: "ops_bot", run: "ops", runLabel: "افحص دلوقتي", job: "أول ما طالب يقابل مشكلة بيبعتله الحل.", did: "ساعد 9 طلاب · رجّع رصيد 2 تحليل · نبّهك على 1 دفع مستني — آخر فحص من 3 دقيقة", status: "ok" },
  { key: "follow_up", icon: "🧲", name: "موظف المتابعة", flag: null, job: "اللي سجّلوا ومحلّلوش ← رسالة لطيفة.", did: "النهارده كلّم 14 · آخر 7 أيام: كلّم 61 واتحرك 22", status: "ok" },
  { key: "sales", icon: "💳", name: "موظف الاشتراكات", flag: null, job: "اللي فتحوا الدفع ومادفعوش.", did: "النهارده كلّم 5 · آخر 7 أيام: كلّم 27 ودفع 6", status: "ok" },
  { key: "aftercare", icon: "🔄", name: "موظف ما بعد المشكلة", flag: null, job: "طالب تحليله فشل ومرجعش.", did: "تابع مع 2 طلاب النهارده", status: "ok" },
  { key: "admin_payment_alerts", icon: "💰", name: "إشعار الدفع الفوري", flag: "admin_payment_alerts", job: "صورة الإيصال على تيليجرام.", did: "بعتلك 4 إيصال آخر 24 ساعة", status: "ok" },
  { key: "daily_admin_report", icon: "📊", name: "التقرير اليومي", flag: "daily_admin_report", run: "report", runLabel: "ابعته دلوقتي", job: "كل يوم الصبح.", did: "اتبعت النهارده ✓", status: "ok" },
  { key: "weekly_digest", icon: "🗓️", name: "ملخص الجمعة للطلاب", flag: "weekly_digest", run: "weekly", runLabel: "ابعته دلوقتي", job: "كل جمعة الصبح.", did: "آخر مرة اتبعت من 1 يوم", status: "ok" },
  { key: "expiry_reminders", icon: "⏳", name: "تذكير التجديد", flag: "expiry_reminders", run: "expiry", runLabel: "شغّله دلوقتي", job: "قبل الانتهاء بـ 3 أيام.", did: "فكّر 3 طلاب آخر 24 ساعة", status: "ok" },
  { key: "auto_refund_stuck", icon: "↩️", name: "رجوع الرصيد التلقائي", flag: "auto_refund_stuck", run: "sweep", runLabel: "افحص دلوقتي", job: "تحليل وقف ← رصيده يرجع.", did: "رجّع رصيد 2 تحليل النهارده", status: "ok" },
  { key: "room_daily", icon: "🌅", name: "سؤال اليوم في أوضة الدفعة", flag: "room_daily", run: "room", runLabel: "نزّل سؤال النهارده", job: "سؤال كل يوم.", did: "لسه منزّلش سؤال النهارده", status: "off", fix: "سؤال اليوم متوقف — شغّله من الزرار لو عايزه." },
];
const STAFF_MISSING = STAFF_FULL.map((c) => (["ops_bot", "follow_up", "sales", "aftercare"].includes(c.key)
  ? c.key === "ops_bot"
    ? { ...c, did: "مفيش مشاكل محتاجة تدخّل آخر 24 ساعة — لسه ماعملش ولا فحص", status: "warn", fix: "محتاج ملف قاعدة البيانات 0032_ops_bot_room_v2.sql يتشغّل في Supabase ← SQL Editor (مرة واحدة).", go: "safety" }
    : { ...c, did: "النهارده كلّم 0", status: "warn", fix: "بيشتغل جوه «موظف الدعم الفوري» — صلّحه (فوق) وده هيشتغل معاه." }
  : c.key === "admin_payment_alerts" || c.key === "daily_admin_report" ? { ...c, status: "warn", fix: "اربط تيليجرام بحسابك الإداري (فوق) عشان توصلك.", go: "team" } : c));

function ops(s: State) {
  if (s === "missing") return { ready: false, today: {}, recent: [], team: null, staff: STAFF_MISSING };
  if (s === "zero") return { ready: true, today: {}, recent: [], team: { days: 7, follow_up: { reached: 0, moved: 0, why: {} }, sales: { reached: 0, moved: 0, why: {} } }, staff: STAFF_FULL.map((c) => ({ ...c, did: "لسه مفيش طلاب", status: c.status === "off" ? "off" : "ok" })) };
  return {
    ready: true, today: { analysis_failed: 4, ticket: 3, follow_up: 14, sales: 5, stuck_refund: 2, payment_wait: 1, aftercare: 2 },
    recent: [
      { id: "1", kind: "analysis_failed", code: "upstream", action: "تحليل فشل ← بعتله الحل على تيليجرام ورصيده رجع", ok: true, created_at: iso(4), user_id: "u1", name: "محمد عبد الرحمن السيد" },
      { id: "2", kind: "ticket", code: "payment", action: "رد مبدئي على رسالة دعم عن الدفع (فودافون كاش)", ok: true, created_at: iso(22), user_id: "u2", name: "سارة أحمد" },
      { id: "3", kind: "payment_wait", code: "monthly", action: "دفع مستني 34 دقيقة ← نبّه الإدارة وطمّن الطالب", ok: true, created_at: iso(41), user_id: "u3", name: "يوسف" },
      { id: "4", kind: "follow_up", code: "files:1", action: "🧲 «لسه ماحللتش؟ ابعت ملفات أول مادة» (تيليجرام)", ok: true, created_at: iso(95), user_id: "u4", name: "نورهان مصطفى" },
    ],
    team: { days: 7, follow_up: { reached: 61, moved: 22, why: { files: 9, how: 4, later: 3 } }, sales: { reached: 27, moved: 6, why: { price: 7, wallet: 3 } } },
    staff: STAFF_FULL,
  };
}

function insights(s: State) {
  const days = Array.from({ length: 14 }, (_, i) => ({ day: day(13 - i), visits: s !== "full" ? 0 : 300 + i * 40, visitors: s !== "full" ? 0 : 180 + ((i * 37) % 120) + i * 12, signups: s === "zero" ? 0 : 2 + (i % 5), analyses: s === "zero" ? 0 : 1 + (i % 3) }));
  if (s === "zero" || s === "missing") {
    return { ready: s !== "missing", funnel: { since: iso(14 * 1440), visitors: 0, opened: 0, signups: s === "missing" ? 34 : 0, analysed: s === "missing" ? 21 : 0, checkout: 0, requested: s === "missing" ? 3 : 0, paid: s === "missing" ? 2 : 0, returned: 0, cohort: true }, exits: [], exitNotes: [], days, today: { visitors: 0, signedIn: 0, now: 0 }, range: { visitors: 0, signedIn: 0, signups: 0, analysed: 0, visits: 0 }, devices: [], pages: [], problems: [], tickets: [] };
  }
  return {
    ready: true,
    funnel: { since: iso(14 * 1440), visitors: 3820, opened: 960, signups: 402, analysed: 251, checkout: 118, requested: 44, paid: 39, returned: 140, cohort: true },
    exits: [{ code: "price", ar: "💸 غالي عليّا دلوقتي", n: 21 }, { code: "later", ar: "⏳ مش محتاجه دلوقتي — هرجع قرب الامتحان", n: 12 }, { code: "payment", ar: "💳 الدفع صعب أو مش عارف أدفع", n: 6 }],
    exitNotes: [{ text: "معنديش فودافون كاش ومش عارف أحوّل من البنك", at: iso(300) }],
    days, today: { visitors: 512, signedIn: 188, now: 23 },
    range: { visitors: 3820, signedIn: 1120, signups: 402, analysed: 251, visits: 9400, opened: 960 },
    devices: [{ name: "mobile", n: 6100 }, { name: "inapp_instagram", n: 1900 }, { name: "desktop", n: 900 }, { name: "app", n: 500 }],
    logins: [{ device: "mobile", opened: 600, done: 410 }, { device: "inapp_instagram", opened: 240, done: 70 }, { device: "desktop", opened: 120, done: 96 }],
    pages: [{ name: "landing", n: 3100 }, { name: "home", n: 2400 }, { name: "result", n: 1400 }, { name: "ask", n: 900 }, { name: "checkout", n: 260 }],
    escape: { banner: 700, tapped: 420, arrived: 300, movie: 40, signedIn: 160 },
    trial: { shown: 900, asked: 340, answered: 320, saved: 120, capped: 30, signedIn: 90 },
    otp: { sent: 210, ok: 170 },
    problems: [
      { code: "upstream", ar: "الذكاء الاصطناعي ماردش", fix: "اتأكد من مفاتيح Gemini/Claude ورصيدها من «فحص الخدمات».", tone: "bad", count: 9, students: 7, last: iso(12), first: iso(500), since: iso(120), state: "back", sample: "503 Service Unavailable: The model is overloaded. Please try again later. (gemini-2.5-flash-preview-05-20)", devices: [{ name: "mobile", n: 6 }, { name: "desktop", n: 3 }] },
      { code: "unreadable", ar: "ملف مش مقروء (صورة مش واضحة أو PDF متشفّر)", fix: "اطلب من الطالب صورة أوضح أو PDF تاني.", tone: "warn", count: 4, students: 3, last: iso(60), first: iso(900), since: iso(900), state: "active", sample: "" },
      { code: "js_error", ar: "التطبيق وقع عند الطالب (خطأ في الصفحة) — 🟢 اتصلّح في النسخة الحالية", fix: "", tone: "info", count: 2, students: 2, last: iso(3000), first: iso(4000), since: iso(4000), state: "solved", solvedAt: iso(3000), fixed: true, sample: "TypeError: Cannot read properties of undefined (reading 'map') at https://tawaqqa.app/assets/index-DbBsxY55.js:1:23456" },
    ],
    tickets: [{ category: "payment", open: 1 }, { category: "bug", open: 1 }],
  };
}

function aiUsage(s: State) {
  if (s === "missing") return { ready: false };
  return { ready: true, today: { ok: 820, fail: 12, cache: 140, paid: 3 }, capacity: 3800, used: 820, pct: 22, projected: 1900, students: 188, perStudent: 4, roomFor: 745, level: "ok", advice: "🟢 المجاني مكفّينا بزيادة — مفيش حاجة تعملها.", providers: [{ name: "gemini", label: "Gemini (جوجل)", ok: 480, fail: 8, est: 500, out: false, note: null }, { name: "groq", label: "Groq", ok: 340, fail: 4, est: 1000, out: false, note: null }], days: Array.from({ length: 7 }, (_, i) => ({ day: day(6 - i), ok: 500 + i * 60, fail: 5, cache: 90 })) };
}

function online(s: State) {
  if (s === "missing") return { ready: false, now: { total: 0, students: 0, guests: 0 }, last15: 0, today: 0, rows: [] };
  if (s === "zero") return { ready: true, now: { total: 0, students: 0, guests: 0 }, last15: 0, today: 0, rows: [] };
  return {
    ready: true, now: { total: 23, students: 15, guests: 8 }, last15: 41, today: 512,
    rows: [
      { visitor: "v1", user_id: "u1", name: "محمد عبد الرحمن السيد إبراهيم", phone: "", level: "university", track: "uni||cairo|med|3", plan: "paid", path: "processing", device: "mobile", since: iso(14), last_seen: iso(0), analysing: true },
      { visitor: "v2", user_id: "u2", name: "سارة أحمد", phone: "", level: "thanaweya", track: "", plan: "free", path: "checkout", device: "inapp_instagram", since: iso(3), last_seen: iso(0), analysing: false },
      { visitor: "v3", user_id: null, name: "", phone: "", level: "", track: "", plan: "free", path: "landing", device: "desktop", since: iso(1), last_seen: iso(0), analysing: false },
    ],
  };
}

const HEALTH = { ok: true, mock: false, schema: "36", last_ai: { at: iso(2), ok: true, status: 200 }, services: { ai: "gemini", ai_chain: [{ name: "Claude Haiku", paid: true, resting: false, restSeconds: 0, lastError: null }, { name: "Groq", resting: false, restSeconds: 0, lastError: null }, { name: "Cerebras", resting: false, restSeconds: 0, lastError: null }] } };

function answer(path: string, s: State): unknown {
  if (path.startsWith("/api/health")) return s === "missing" ? { ...HEALTH, schema: "25" } : HEALTH;
  if (path.startsWith("/api/admin/overview")) return overview(s);
  if (path.startsWith("/api/admin/ops")) return ops(s);
  if (path.startsWith("/api/admin/insights")) return insights(s);
  if (path.startsWith("/api/admin/ai-usage")) return aiUsage(s);
  if (path.startsWith("/api/admin/analysis-metrics")) return { days: 7, total: s === "zero" ? 0 : 64, done: s === "zero" ? 0 : 51, failed: s === "zero" ? 0 : 7, refunded: s === "zero" ? 0 : 1, running: s === "zero" ? 0 : 2, stuck: 0, successRate: s === "zero" ? null : 53 / 57, platformFailed: s === "zero" ? 0 : 4, studentSide: s === "zero" ? 0 : 2, inQueue: s === "zero" ? 0 : 3, doneLater: s === "zero" ? 0 : 2, duration: s === "zero" ? null : { p50: 74, p95: 212, p99: 271, n: 51 }, firstResult: s === "zero" ? null : { p50: 21, p95: 64, n: 18 }, reasons: s === "zero" ? [] : [{ reason: "timeout", n: 4 }, { reason: "rate_limited", n: 3 }, { reason: "killed", n: 1 }], queue: { waiting: s === "zero" ? 0 : 3, running: 0, done: 5, failed: 0, retries: 6, maxAttempts: 3 }, providers: [{ name: "Groq", resting: false, restSeconds: 0, lastError: null }, { name: "Cerebras", resting: true, restSeconds: 600, lastError: "401" }], geminiOn: true, geminiStrongLeft: false, paidProviders: [] };
  if (path.startsWith("/api/admin/analysis-queue/retry-now")) return { due: 3, woke: true };
  if (path.startsWith("/api/admin/online")) return online(s);
  if (path.startsWith("/api/admin/telegram/links")) return { rows: s === "full" ? [{ user_id: "u1", name: "محمد عبد الرحمن", email: "m@example.com", track: "", paid: true, username: "mohamed_abdelrahman_2007", linked_at: iso(3000), last_at: iso(30), stopped_at: null }] : [] };
  if (path.startsWith("/api/admin/automation/run")) return { ran: true, refunded: 0, payments: 0, alerts: 0, follow: 1, sales: 0, sent: 0 };
  return {};
}

let installed: State | null = null;
function installFetch(s: State) {
  if (installed === s) return;
  installed = s;
  const real = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, location.href);
    if (!url.pathname.startsWith("/api/")) return real(input, init);
    await new Promise((ok) => setTimeout(ok, 60));
    // «error»: every admin call fails like a crashed server (the health card keeps working).
    if (s === "error" && url.pathname.startsWith("/api/admin")) return new Response(JSON.stringify({ error: "internal" }), { status: 500, headers: { "content-type": "application/json" } });
    return new Response(JSON.stringify(answer(url.pathname + url.search, s)), { status: 200, headers: { "content-type": "application/json" } });
  };
}

const TABS: { id: "today" | "team" | "growth"; label: string }[] = [{ id: "today", label: "🏠 النهارده" }, { id: "team", label: "🤖 الموظفين" }, { id: "growth", label: "📈 النمو" }];

export function AdminPreview({ tab: tab0, state }: { tab: string | null; state: string | null }) {
  const s = (["full", "zero", "missing", "error"].includes(state ?? "") ? state : "full") as State;
  installFetch(s);
  const [tab, setTab] = useState<AdminSection>((TABS.some((t) => t.id === tab0) ? tab0 : "today") as AdminSection);
  const go = (x: AdminSection) => { if (TABS.some((t) => t.id === x)) setTab(x); };
  const cur = TABS.find((t) => t.id === tab)!;
  return (
    <main className="screen wide adm adm2">
      <section className="adm-main">
        <header className="adm-head">
          <span className="adm-crumb">🎛️ إدارة توقّع · معاينة ({s})</span>
          <h2>{cur.label}</h2>
        </header>
        <div className="adm-body stack-lg">
          {tab === "today" && <AdminToday go={go} />}
          {tab === "team" && <AdminTeam go={go} />}
          {tab === "growth" && <AdminGrowth go={go} />}
        </div>
      </section>
    </main>
  );
}
