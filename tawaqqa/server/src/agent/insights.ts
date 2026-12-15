/**
 * «📈 الزيارات ومشاكل الطلاب» — who visits (signed in or not), how many sign up and analyse, and every
 * problem students hit (failed analyses, server errors, app crashes, open tickets), each explained in
 * plain Egyptian Arabic with what to do about it. Events live in app_events (migration 0026).
 */
import * as cloud from "../cloud.js";
import { cairoDayStart, cairoMidnight } from "../limits.js";

export type EventKind = "visit" | "problem" | "exit";

/** «🚪 ليه بيمشوا»: the one-tap answer a student gives when leaving the subscribe page without paying. */
export const EXIT_REASONS: Record<string, string> = {
  price: "💸 غالي عليّا دلوقتي",
  unsure: "🤔 مش متأكد إنه هيفيدني",
  quality: "😕 النتيجة ماكانتش مظبوطة / مش اللي متوقعه",
  payment: "💳 الدفع صعب أو مش عارف أدفع",
  later: "⏳ مش محتاجه دلوقتي — هرجع قرب الامتحان",
  parent: "👨‍👩‍👦 لازم أسأل أهلي الأول",
  other: "✍️ حاجة تانية",
};
export interface TrackIn { kind: EventKind; visitor: string; path?: string; code?: string; detail?: Record<string, unknown>; device?: string }

/** Missing table (0026 not run) → silently skipped. */
export async function recordEvent(e: TrackIn, userId: string | null): Promise<boolean> {
  if (!cloud.cloudMode) return false;
  const { error } = await cloud.admin!.from("app_events").insert({
    kind: e.kind, visitor: e.visitor.slice(0, 64), user_id: userId, path: (e.path ?? "").slice(0, 120), code: (e.code ?? "").slice(0, 60),
    detail: Object.fromEntries(Object.entries(e.detail ?? {}).slice(0, 8).map(([k, v]) => [k.slice(0, 30), String(v).slice(0, 300)])), device: (e.device ?? "").slice(0, 20),
  });
  return !error;
}

/** Rows written today (Cairo day) for a server-side counter such as «try_served»; null without the cloud or on error. */
export async function countToday(path: string, visitor?: string): Promise<number | null> {
  if (!cloud.cloudMode) return null;
  const start = cairoDayStart(new Date()).toISOString();
  // Only rows the server itself wrote (device «server»): the public /api/track can't inflate the count.
  let q = cloud.admin!.from("app_events").select("id", { count: "exact", head: true }).eq("path", path).eq("device", "server").gte("created_at", start);
  if (visitor) q = q.eq("visitor", visitor.slice(0, 64));
  const { count, error } = await q;
  return error ? null : count ?? 0;
}

/** What each problem means and what to do — shown to the admin. */
export const PROBLEMS: Record<string, { ar: string; fix: string; tone: "bad" | "warn" | "info" }> = {
  timeout: { ar: "التحليل أخد وقت أطول من اللازم واتلغى (والرصيد رجع)", fix: "غالبًا ملفات كتير أو كتاب كبير مرة واحدة — الطالب يرفع على دفعتين.", tone: "bad" },
  login_google: { ar: "الدخول بجوجل فشل عند الطالب", fix: "شوف «🔐 الدخول نجح لكام واحد» تحت — لو التطبيق أقل بكتير، يبقى جوجل مش شغال جوه التطبيق.", tone: "bad" },
  login_email_send: { ar: "كود الإيميل ماتبعتش", fix: "اتأكد من خدمة الإيميل (Resend/SMTP) من «فحص الخدمات».", tone: "bad" },
  login_email_code: { ar: "الطالب كتب كود الإيميل غلط أو انتهى", fix: "طبيعي أحيانًا — لو كتير يبقى الإيميل بيتأخر في الوصول.", tone: "warn" },
  internal: { ar: "خطأ من السيرفر", fix: "افتح سجلات Vercel للوقت ده، أو ابعتلي الكود.", tone: "bad" },
  upstream: { ar: "الذكاء الاصطناعي ماردش", fix: "اتأكد من مفاتيح Gemini/Claude ورصيدها من «فحص الخدمات».", tone: "bad" },
  bad_output: { ar: "رد الذكاء الاصطناعي كان ناقص", fix: "بيحصل نادرًا — لو اتكرر كتير بلغني.", tone: "warn" },
  network: { ar: "النت فصل عند الطالب", fix: "مش مشكلة عندنا — التطبيق بيكمّل لوحده لما النت يرجع.", tone: "info" },
  busy: { ar: "ضغط عالي على الذكاء الاصطناعي", fix: "لو بيتكرر كل يوم: ارفع حدود الـAPI أو ضيف مفتاح احتياطي.", tone: "warn" },
  rate_limited: { ar: "الطالب عمل طلبات كتير ورا بعض", fix: "حماية طبيعية من الإساءة.", tone: "info" },
  global_limit: { ar: "وصلنا الحد اليومي للمنصة كلها", fix: "ارفع الحد اليومي من الإعدادات أو رصيد الـAPI.", tone: "bad" },
  ip_limit: { ar: "أجهزة كتير من نفس الشبكة", fix: "غالبًا سكن طلبة أو نت جامعة — طبيعي.", tone: "info" },
  quota_exceeded: { ar: "رصيد الطالب خلص", fix: "💰 فرصة: دول طلاب عايزين يكمّلوا — ابعتلهم عرض اشتراك.", tone: "warn" },
  unreadable: { ar: "ملف مش مقروء (صورة مش واضحة أو PDF متشفّر)", fix: "اطلب من الطالب صورة أوضح أو PDF تاني.", tone: "warn" },
  no_material: { ar: "الطالب ماحطّش ملفات كفاية", fix: "طبيعي.", tone: "info" },
  too_large: { ar: "الملفات أكبر من الحد", fix: "الكتب الكبيرة تتحلل من «لخّص الكتاب».", tone: "warn" },
  unsupported_type: { ar: "نوع ملف مش مدعوم (Word/PowerPoint…)", fix: "لو بيتكرر: فكّر ندعم Word — قولّي.", tone: "warn" },
  refused: { ar: "الذكاء الاصطناعي رفض المحتوى", fix: "راجع الملف لو الطالب اشتكى.", tone: "warn" },
  cancelled: { ar: "الطالب لغى التحليل بنفسه", fix: "لو كتير: التحليل بطيء عليهم.", tone: "info" },
  device_limit: { ar: "حساب اتفتح من أجهزة كتير", fix: "ممكن مشاركة حساب — أو غيّر موبايله.", tone: "warn" },
  suspended: { ar: "حساب موقوف حاول يدخل", fix: "—", tone: "info" },
  unauthorized: { ar: "الجلسة خلصت ومحتاج يسجل دخول تاني", fix: "طبيعي.", tone: "info" },
  need_profile: { ar: "حساب من غير بيانات (رقم/اسم)", fix: "طبيعي — بيكمّلها في التسجيل.", tone: "info" },
  js_error: { ar: "التطبيق وقع عند الطالب (خطأ في الصفحة)", fix: "ابعتلي الرسالة اللي ظاهرة تحت وأصلحها.", tone: "bad" },
  render_error: { ar: "شاشة وقعت عند الطالب", fix: "التطبيق بيعيد التحميل لوحده بعد أي تحديث؛ لو بيتكرر بعد كده ابعتلي الرسالة.", tone: "bad" },
  upload_fetch: { ar: "السيرفر ماعرفش يجيب الملفات اللي الطالب رفعها", fix: "غالبًا الرفع اتقطع في النص — الطالب يرفع تاني. السبب الدقيق مكتوب تحت.", tone: "warn" },
  ai_error: { ar: "الذكاء الاصطناعي رجّع خطأ", fix: "السلسلة بتجرب المزود اللي بعده لوحدها؛ لو بيتكرر جرّب «🧪 جرّب السلسلة».", tone: "warn" },
  aborted: { ar: "التحليل اتقطع قبل ما يخلص", fix: "غالبًا الطالب قفل الصفحة أو النت فصل — الرصيد بيرجع.", tone: "info" },
  unconfigured: { ar: "مفيش مزود ذكاء اصطناعي شغال", fix: "شوف «فحص الخدمات» في الأدمن.", tone: "bad" },
  missing_file: { ar: "ملف مرفوع اختفى قبل التحليل", fix: "الطالب يرفع تاني.", tone: "warn" },
  upload_failed: { ar: "الرفع فشل عند الطالب", fix: "نت ضعيف غالبًا — التطبيق بيعيد المحاولة 4 مرات لوحده.", tone: "warn" },
  killed_refunded: { ar: "التحليل اتقطع في النص (السيرفر قفله) — والرصيد رجع للطالب تلقائي", fix: "مش محتاج تعمل حاجة؛ لو اتكرر كتير يبقى التحليلات بتاخد وقت أطول من حد السيرفر — قولّي.", tone: "info" },
  generic: { ar: "خطأ مش معروف", fix: "لو بيتكرر ابعتلي التفاصيل.", tone: "warn" },
};

/** Codes that are walls or normal life (a used-up quota, a session that ended), not something broken. */
const NOT_BROKEN = new Set(["quota_exceeded", "unauthorized", "need_profile", "suspended", "no_material", "rate_limited", "ip_limit", "network", "cancelled", "exam_blackout", "choose_course"]);

/**
 * Pure: the admin's «النهارده» pulse from one day of app_events + failed analyses — distinct visitors (the admins'
 * own devices left out) and the real problems students hit (info-level noise and normal walls left out).
 */
export function todayPulse(
  events: { kind: string; visitor: string; user_id: string | null; path: string; code: string }[],
  jobs: { user_id: string; error: string | null }[],
  adminIds: Set<string>,
): { visitors: number; problems: { kinds: number; students: number; top: string | null } } {
  const adminDevices = new Set(events.filter((e) => (e.user_id && adminIds.has(e.user_id)) || e.path === "admin").map((e) => e.visitor));
  const mine = events.filter((e) => !adminDevices.has(e.visitor) && !(e.user_id && adminIds.has(e.user_id)));
  const visitors = new Set(mine.filter((e) => e.kind === "visit" && e.path !== "try_served" && e.path !== "checkout_exit").map((e) => e.visitor)).size;
  const real = (code: string) => !NOT_BROKEN.has(code) && (PROBLEMS[code]?.tone ?? "warn") !== "info";
  const hits = [
    ...mine.filter((e) => e.kind === "problem").map((e) => ({ code: e.code || "generic", who: e.user_id ?? e.visitor })),
    ...jobs.filter((j) => j.error !== "cancelled" && !adminIds.has(j.user_id)).map((j) => ({ code: (j.error || "internal").split(":")[0].trim(), who: j.user_id })),
  ].filter((h) => real(h.code));
  const byCode = new Map<string, Set<string>>();
  for (const h of hits) byCode.set(h.code, (byCode.get(h.code) ?? new Set<string>()).add(h.who));
  const top = [...byCode].sort((a, b) => b[1].size - a[1].size)[0]?.[0] ?? null;
  return { visitors, problems: { kinds: byCode.size, students: new Set(hits.map((h) => h.who)).size, top: top ? (PROBLEMS[top]?.ar ?? top) : null } };
}

const cairoDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

/** active = happening now · back = was quiet ≥ 24 h and came back · solved = fixed in the live code, or quiet ≥ 48 h. */
export type ProblemState = "active" | "back" | "solved";
export const QUIET_MS = 48 * 3_600_000;
const GAP_MS = 24 * 3_600_000;
const DROP_MS = 7 * 86_400_000;
/** Pure: where one problem stands, from its occurrence times. */
export function problemLife(times: number[], now: number, fixedInLive: boolean): { first: number; last: number; since: number; state: ProblemState; solvedAt: number | null } {
  const ts = [...times].sort((a, b) => a - b);
  const first = ts[0];
  const last = ts[ts.length - 1];
  let since = first;
  let back = false;
  for (let i = 1; i < ts.length; i++) if (ts[i] - ts[i - 1] >= GAP_MS) { since = ts[i]; back = true; }
  if (fixedInLive || now - last >= QUIET_MS) return { first, last, since, state: "solved", solvedAt: last };
  return { first, last, since, state: back ? "back" : "active", solvedAt: null };
}

export interface Insights {
  ready: boolean;
  /** Ch.35: per feature, how many visitors opened it → started → finished (paths «f_<id>_<step>»). */
  features?: { id: string; open: number; start: number; done: number }[];
  firstValue?: { newcomers: number; reached: number; medianMin: number | null; within10: number; choices: { id: string; n: number }[]; asked: number };
  funnel: { since: string; visitors: number; opened: number; signups: number; analysed: number; checkout?: number; requested?: number; paid?: number; returned?: number; cohort?: boolean };
  exits?: { code: string; ar: string; n: number }[];
  exitNotes?: { text: string; at: string }[];
  days: { day: string; visits: number; visitors: number; active?: number; signups: number; analyses: number }[];
  /** Signed-in students: today, of them came back (not new today), any day this week, 3+ days this week. */
  active?: { today: number; returning: number; week: number; regulars: number };
  today: { visitors: number; signedIn: number; now: number };
  range: { visitors: number; signedIn: number; signups: number; analysed: number; visits: number; opened?: number };
  devices: { name: string; n: number }[];
  /** Of those who opened sign-in on each device, how many actually got in (same visitor id, signed in later). */
  logins?: { device: string; opened: number; done: number }[];
  pages: { name: string; n: number }[];
  escape?: { banner: number; tapped: number; arrived: number; movie: number; signedIn: number };
  trial?: { shown: number; asked: number; answered: number; saved: number; capped: number; signedIn: number };
  otp?: { sent: number; ok: number };
  problems: { code: string; ar: string; fix: string; tone: string; count: number; students: number; last: string; sample: string; fixed?: boolean; devices?: { name: string; n: number }[];
    /** First time it happened in the window, when the current wave started, and where it stands. */
    first?: string; since?: string; state?: ProblemState; solvedAt?: string | null }[];
  tickets: { category: string; open: number }[];
}

/** Pure (Ch.35): unique visitors per feature step from «f_<feature>_<open|start|done>» visits, busiest first. */
export function featureFunnel(visits: { visitor: string; path: string }[]): { id: string; open: number; start: number; done: number }[] {
  const by = new Map<string, Record<"open" | "start" | "done", Set<string>>>();
  for (const v of visits) {
    const m = /^f_([a-z]+)_(open|start|done)$/.exec(v.path);
    if (!m) continue;
    const g = by.get(m[1]) ?? { open: new Set<string>(), start: new Set<string>(), done: new Set<string>() };
    g[m[2] as "open"].add(v.visitor);
    by.set(m[1], g);
  }
  // A student who started without an «open» event (deep link) still counts as having opened it.
  return [...by].map(([id, g]) => {
    const start = new Set([...g.start, ...g.done]);
    return { id, open: new Set([...g.open, ...start]).size, start: start.size, done: g.done.size };
  }).sort((a, b) => b.open - a.open || a.id.localeCompare(b.id));
}

/** Pure: builds the dashboard from raw rows (unit-tested). */
export function buildInsights(input: {
  events: { kind: string; visitor: string; user_id: string | null; path: string; code: string; detail: Record<string, unknown> | null; device: string; created_at: string }[];
  jobs: { user_id: string; status: string; error: string | null; created_at: string }[];
  signups: { id?: string; created_at: string }[];
  analyses: { user_id: string; created_at: string }[];
  tickets: { category: string; status: string }[];
  payments?: { user_id: string; status: string; created_at: string; method?: string }[];
  /** Count every step after «سجّلوا» only for the students who signed up in the window (production). */
  cohort?: boolean;
  days: number;
  now: Date;
  ready: boolean;
  /** What is live now: the commit and the web bundle — a problem seen only on older code is already fixed. */
  live?: { build?: string | null; bundle?: string | null };
}): Insights {
  const { events, jobs, signups, analyses, tickets, days, now } = input;
  const dayKeys = Array.from({ length: days }, (_, i) => cairoDay(new Date(now.getTime() - (days - 1 - i) * 86_400_000)));
  const series = new Map(dayKeys.map((d) => [d, { day: d, visits: 0, visitors: new Set<string>(), active: new Set<string>(), signups: 0, analyses: 0 }]));
  const isExit = (e: { kind: string; path?: string | null }) => e.kind === "exit" || (e.kind === "visit" && e.path === "checkout_exit");
  const visits = events.filter((e) => e.kind === "visit" && !isExit(e) && e.path !== "try_served"); // try_served: a server-side counter, not a visit
  for (const v of visits) {
    const s = series.get(cairoDay(new Date(v.created_at)));
    if (s) { s.visits++; s.visitors.add(v.visitor); if (v.user_id) s.active.add(v.user_id); }
  }
  for (const u of signups) { const s = series.get(cairoDay(new Date(u.created_at))); if (s) s.signups++; }
  for (const a of analyses) { const s = series.get(cairoDay(new Date(a.created_at))); if (s) s.analyses++; }
  const today = cairoDay(now);
  const todayV = visits.filter((v) => cairoDay(new Date(v.created_at)) === today);
  const count = <T,>(xs: T[], key: (x: T) => string) => {
    const m = new Map<string, number>();
    for (const x of xs) m.set(key(x), (m.get(key(x)) ?? 0) + 1);
    return [...m].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n);
  };
  // Problems: what the app reported + analyses that failed on the server.
  const live = input.live ?? {};
  /** Sent by code older than what's live (its build, or the bundle named in the error, isn't the current one). */
  const oldCode = (d: Record<string, unknown> | null, sample: string) => {
    const build = (d as { build?: string } | null)?.build;
    if (build && live.build && build !== "dev") return build !== live.build;
    const bundle = /index-([A-Za-z0-9_-]+)\.js/.exec(sample)?.[1];
    return !!(bundle && live.bundle && bundle !== live.bundle);
  };
  const raw: { code: string; who: string; at: string; sample: string; old?: boolean; device?: string }[] = [
    ...events.filter((e) => e.kind === "problem").map((e) => {
      const sample = String((e.detail as { message?: string; where?: string } | null)?.message ?? (e.detail as { where?: string } | null)?.where ?? e.path ?? "");
      return { code: e.code || "generic", who: e.user_id ?? e.visitor, at: e.created_at, sample, old: oldCode(e.detail, sample), device: e.device || "—" };
    }),
    ...jobs.filter((j) => (j.status === "failed" || j.status === "refunded") && j.error !== "cancelled").map((j) => {
      // Stored as «code: real reason» since the fix; older rows are just the code.
      const [code, ...why] = (j.error || (j.status === "refunded" ? "timeout" : "internal")).split(": ");
      return { code: code.trim(), who: j.user_id, at: j.created_at, sample: why.join(": ") || (j.status === "refunded" ? "اتعمله استرداد تلقائي" : "تحليل فشل على السيرفر") };
    }),
  ];
  const byCode = new Map<string, { count: number; who: Set<string>; last: string; sample: string; fresh: number; dev: Map<string, number>; times: number[] }>();
  for (const p of raw) {
    const key = `${p.code}${p.old ? "\u0000old" : ""}`;
    const g = byCode.get(key) ?? { count: 0, who: new Set<string>(), last: "", sample: "", fresh: 0, dev: new Map<string, number>(), times: [] };
    g.count++; g.who.add(p.who); g.times.push(new Date(p.at).getTime());
    if (!p.old) g.fresh++;
    if (p.device) g.dev.set(p.device, (g.dev.get(p.device) ?? 0) + 1);
    if (p.at > g.last) { g.last = p.at; g.sample = p.sample.slice(0, 160); }
    byCode.set(key, g);
  }
  const tone = { bad: 0, warn: 1, info: 2 } as Record<string, number>;
  const rank = { back: 0, active: 1, solved: 2 } as Record<string, number>;
  const iso = (x: number | null) => (x === null ? null : new Date(x).toISOString());
  const problems = [...byCode].map(([key, g]) => {
    const life = problemLife(g.times, now.getTime(), g.fresh === 0);
    const lifeOut = { first: iso(life.first)!, since: iso(life.since)!, state: life.state, solvedAt: iso(life.solvedAt) };
    return { ...describe(key, g), ...lifeOut };
  })
    // Solved more than a week ago: gone from the page (it's history, not something to act on).
    .filter((p) => !(p.state === "solved" && now.getTime() - new Date(p.last).getTime() > DROP_MS))
    .sort((a, b) => rank[a.state] - rank[b.state] || tone[a.tone] - tone[b.tone] || b.students - a.students || b.count - a.count);
  function describe(key: string, g: { count: number; who: Set<string>; last: string; sample: string; fresh: number; dev: Map<string, number> }) {
    const code = key.split("\u0000")[0];
    const info = PROBLEMS[code] ?? PROBLEMS.generic;
    // An unknown code still shows itself, so «خطأ مش معروف» always comes with something to act on.
    const devices = [...g.dev].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n);
    // Every occurrence came from older code than what's live: it's fixed; it fades as students reopen / update.
    if (g.fresh === 0) {
      const app = g.dev.get("app") ?? 0;
      return { code, ar: `${PROBLEMS[code] ? info.ar : `${info.ar} (${code})`} — 🟢 اتصلّح في النسخة الحالية`, fix: app ? "بيظهر بس عند اللي فاتحين نسخة قديمة. على الموقع هيختفي لوحده لما يفتحوا تاني؛ في تطبيق أندرويد محتاج ترفع النسخة الجديدة على Google Play." : "بيظهر بس عند اللي كانوا فاتحين الصفحة قبل الإصلاح — هيختفي لوحده لما يفتحوا تاني.", tone: "info", count: g.count, students: g.who.size, last: g.last, sample: g.sample, fixed: true, devices };
    }
    return { code, ar: PROBLEMS[code] ? info.ar : `${info.ar} (${code})`, fix: info.fix, tone: info.tone, count: g.count, students: g.who.size, last: g.last, sample: g.sample, devices };
  }
  // The funnel compares like with like: sign-ups and analyses only since visits started being recorded
  // (before migration 0026 there were sign-ups but no visits, which made «0%» and «21 of 0»).
  // No visits at all → the window's own start (not «now», which zeroed every sign-up).
  const windowStart = cairoMidnight(dayKeys[0]).toISOString();
  const since = visits.length ? visits.reduce((m, v) => (v.created_at < m ? v.created_at : m), visits[0].created_at) : windowStart;
  const newcomers = signups.filter((u) => u.created_at >= since);
  // Cohort (production): every step after «سجّلوا» counts only the students who signed up in the window, so a
  // step can never be bigger than the one before it (old students paying today made «140%» before).
  const cohort = input.cohort ? new Set(newcomers.map((u) => u.id).filter((x): x is string => !!x)) : null;
  const inCohort = (uid: string | null | undefined) => !!uid && (!cohort || cohort.has(uid));
  // An unfinished instant payment (Paymob «pending») is a checkout the student left, not a payment sent.
  const sentPayments = (input.payments ?? []).filter((p) => p.created_at >= since && (p.method !== "paymob" || p.status === "approved"));
  const funnel = {
    since,
    visitors: new Set(visits.map((v) => v.visitor)).size,
    opened: new Set(visits.filter((v) => v.path === "signin_open").map((v) => v.visitor)).size,
    signups: newcomers.length,
    analysed: new Set(analyses.filter((a) => a.created_at >= since && inCohort(a.user_id)).map((a) => a.user_id)).size,
    // After the analysis: did they come back another day, open the subscribe page, send a payment, get activated?
    returned: (() => {
      const daysOf = new Map<string, Set<string>>();
      for (const v of visits) if (v.user_id && inCohort(v.user_id)) { const d = daysOf.get(v.user_id) ?? new Set<string>(); d.add(cairoDay(new Date(v.created_at))); daysOf.set(v.user_id, d); }
      return [...daysOf.values()].filter((d) => d.size >= 2).length;
    })(),
    checkout: new Set(visits.filter((v) => v.path === "checkout" && inCohort(v.user_id)).map((v) => v.user_id)).size,
    requested: new Set(sentPayments.filter((p) => inCohort(p.user_id)).map((p) => p.user_id)).size,
    paid: new Set(sentPayments.filter((p) => p.status === "approved" && inCohort(p.user_id)).map((p) => p.user_id)).size,
    cohort: !!cohort,
  };
  // Ch.19 «First Value»: minutes from sign-up to the first real study result (an analysis), for this window's
  // newcomers; plus what they answered on «إيه أكتر حاجة مضايقاك؟». Account creation is not value.
  const firstValue = (() => {
    const firstAt = new Map<string, string>();
    for (const a of analyses) if (a.user_id && (!firstAt.has(a.user_id) || a.created_at < firstAt.get(a.user_id)!)) firstAt.set(a.user_id, a.created_at);
    const mins = newcomers.filter((u) => u.id && firstAt.has(u.id)).map((u) => Math.max(0, Math.round((new Date(firstAt.get(u.id!)!).getTime() - new Date(u.created_at).getTime()) / 60_000))).sort((a, b) => a - b);
    const choices = count(visits.filter((v) => /^first_ask_(?!shown|go_)/.test(v.path)), (v) => v.path.replace("first_ask_", "")).map((x) => ({ id: x.name, n: x.n }));
    return { newcomers: newcomers.length, reached: mins.length, medianMin: mins.length ? mins[Math.floor(mins.length / 2)] : null, within10: mins.filter((m) => m <= 10).length, choices, asked: new Set(visits.filter((v) => v.path === "first_ask_shown").map((v) => v.visitor)).size };
  })();
  const features = featureFunnel(visits);
  const exitRows = events.filter(isExit);
  // One answer per student (their latest).
  const lastExit = new Map<string, (typeof exitRows)[number]>();
  for (const e of exitRows) { const who = e.user_id ?? e.visitor; const cur = lastExit.get(who); if (!cur || e.created_at > cur.created_at) lastExit.set(who, e); }
  const exits = count([...lastExit.values()], (e) => (EXIT_REASONS[e.code] ? e.code : "other")).map((x) => ({ code: x.name, ar: EXIT_REASONS[x.name], n: x.n }));
  const exitNotes = [...lastExit.values()].map((e) => ({ text: String((e.detail as { note?: string } | null)?.note ?? "").trim(), at: e.created_at })).filter((x) => x.text).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 12);
  return {
    ready: input.ready,
    funnel,
    firstValue,
    features,
    exits,
    exitNotes,
    days: [...series.values()].map((s) => ({ day: s.day, visits: s.visits, visitors: s.visitors.size, active: s.active.size, signups: s.signups, analyses: s.analyses })),
    // «👥 النشطين»: signed-in students per day (people, not devices); «رجعوا» = active today but signed up before today;
    // «منتظمين» = opened it on 3+ different days of the last 7.
    active: (() => {
      const last7 = new Set(dayKeys.slice(-7));
      const daysOf = new Map<string, Set<string>>();
      for (const v of visits) if (v.user_id) { const d = cairoDay(new Date(v.created_at)); if (!last7.has(d)) continue; const g = daysOf.get(v.user_id) ?? new Set<string>(); g.add(d); daysOf.set(v.user_id, g); }
      const todaySet = series.get(today)?.active ?? new Set<string>();
      const newToday = new Set(signups.filter((u) => u.id && cairoDay(new Date(u.created_at)) === today).map((u) => u.id!));
      return { today: todaySet.size, returning: [...todaySet].filter((u) => !newToday.has(u)).length, week: daysOf.size, regulars: [...daysOf.values()].filter((d) => d.size >= 3).length };
    })(),
    today: { visitors: new Set(todayV.map((v) => v.visitor)).size, signedIn: new Set(todayV.filter((v) => v.user_id).map((v) => v.user_id)).size, now: new Set(visits.filter((v) => now.getTime() - new Date(v.created_at).getTime() < 5 * 60_000).map((v) => v.visitor)).size },
    range: { opened: new Set(visits.filter((v) => v.path === "signin_open").map((v) => v.visitor)).size, visitors: new Set(visits.map((v) => v.visitor)).size, signedIn: new Set(visits.filter((v) => v.user_id).map((v) => v.user_id)).size, signups: signups.length, analysed: new Set(analyses.map((a) => a.user_id)).size, visits: visits.length },
    devices: count(visits, (v) => v.device || "—").slice(0, 4),
    logins: (() => {
      const signedIn = new Set(visits.filter((v) => v.user_id).map((v) => v.visitor));
      const by = new Map<string, { opened: Set<string>; done: Set<string> }>();
      for (const v of visits) {
        if (v.path !== "signin_open") continue;
        const g = by.get(v.device || "—") ?? { opened: new Set<string>(), done: new Set<string>() };
        g.opened.add(v.visitor);
        if (signedIn.has(v.visitor)) g.done.add(v.visitor);
        by.set(v.device || "—", g);
      }
      return [...by].map(([device, g]) => ({ device, opened: g.opened.size, done: g.done.size })).sort((a, b) => b.opened - a.opened);
    })(),
    pages: count(visits.filter((v) => v.path !== "signin_open" && !/^(inapp_|pwa_|try_|otp_|f_)/.test(v.path)), (v) => v.path || "—").slice(0, 8),
    // «🌐 جايين من جوه إنستجرام»: saw the «open in browser» card → tapped → arrived in the real browser → signed in.
    escape: (() => {
      const who = (f: (p: string) => boolean) => new Set(visits.filter((v) => f(v.path)).map((v) => v.visitor));
      const banner = who((p) => p === "inapp_banner");
      const tapped = who((p) => p.startsWith("inapp_escape") || p === "inapp_copy");
      const arrived = who((p) => p === "inapp_arrived");
      const signed = new Set(visits.filter((v) => v.user_id).map((v) => v.visitor));
      return { banner: banner.size, tapped: tapped.size, arrived: arrived.size, movie: who((p) => p === "inapp_movie").size, signedIn: [...banner].filter((v) => signed.has(v)).length };
    })(),
    // «✨ جرّب من غير تسجيل»: saw the box → asked → got an explanation → pressed save → signed in.
    trial: (() => {
      const who = (p: string) => new Set(visits.filter((v) => v.path === p).map((v) => v.visitor));
      const signed = new Set(visits.filter((v) => v.user_id).map((v) => v.visitor));
      const asked = who("try_ask");
      return { shown: who("try_shown").size, asked: asked.size, answered: who("try_answer").size, saved: who("try_save").size, capped: who("try_capped").size, signedIn: [...asked].filter((v) => signed.has(v)).length };
    })(),
    // The email-code round trip: code sent → code accepted.
    otp: { sent: new Set(visits.filter((v) => v.path === "otp_sent").map((v) => v.visitor)).size, ok: new Set(visits.filter((v) => v.path === "otp_ok").map((v) => v.visitor)).size },
    problems,
    tickets: count(tickets.filter((t) => t.status === "open"), (t) => t.category).map((x) => ({ category: x.name, open: x.n })),
  };
}

/** The web bundle the site serves right now (read from its own page, cached 10 minutes). */
let bundleCache: { name: string | null; at: number } = { name: null, at: 0 };
async function liveBundle(site: string): Promise<string | null> {
  if (!site) return null;
  if (Date.now() - bundleCache.at < 10 * 60_000) return bundleCache.name;
  try {
    const html = await (await fetch(`${site.replace(/\/$/, "")}/`, { signal: AbortSignal.timeout(3000) })).text();
    bundleCache = { name: /\/assets\/index-([A-Za-z0-9_-]+)\.js/.exec(html)?.[1] ?? null, at: Date.now() };
  } catch {
    bundleCache = { name: null, at: Date.now() };
  }
  return bundleCache.name;
}

export async function insights(days = 14, now = new Date(), appUrl = ""): Promise<Insights> {
  const db = cloud.admin!;
  // From the start (Cairo midnight) of the first day on the chart — not «now − N×24h», which cut that day in half.
  const since = cairoMidnight(cairoDay(new Date(now.getTime() - (days - 1) * 86_400_000))).toISOString();
  const [ev, jobs, signups, analyses, tickets, admins] = await Promise.all([
    // Paged: one response is capped at 1000 rows, which made the page count only the last few hours.
    cloud.allRows((a, b) => db.from("app_events").select("kind,visitor,user_id,path,code,detail,device,created_at").gte("created_at", since).order("created_at", { ascending: false }).range(a, b), 60000),
    cloud.allRows((a, b) => db.from("analysis_jobs").select("user_id,status,error,created_at").gte("created_at", since).order("created_at").range(a, b), 10000),
    cloud.allRows((a, b) => db.from("profiles").select("id,created_at,role").gte("created_at", since).order("created_at").range(a, b)),
    cloud.allRows((a, b) => db.from("analyses").select("user_id,created_at").gte("created_at", since).order("created_at").range(a, b)),
    db.from("tickets").select("category,status").eq("status", "open").limit(1000),
    db.from("profiles").select("id").eq("role", "admin").limit(50),
  ]);
  const payments = await cloud.allRows((a, b) => db.from("payments").select("user_id,status,created_at,method").gte("created_at", since).order("created_at").range(a, b), 10000);
  // The admin's own browsing isn't a student visit: drop admin accounts and every device they used.
  const adminIds = new Set(((admins.data ?? []) as { id: string }[]).map((a) => a.id));
  const rows = (ev.data ?? []) as { visitor: string; user_id: string | null; path: string }[];
  const adminDevices = new Set(rows.filter((e) => (e.user_id && adminIds.has(e.user_id)) || e.path === "admin").map((e) => e.visitor));
  const events = rows.filter((e) => !adminDevices.has(e.visitor) && !(e.user_id && adminIds.has(e.user_id)));
  return buildInsights({
    events: events as never, jobs: (jobs.data ?? []) as never, signups: ((signups.data ?? []) as { id: string; role?: string; created_at: string }[]).filter((u) => u.role !== "admin" && !adminIds.has(u.id)) as never, cohort: true, analyses: (analyses.data ?? []) as never, tickets: (tickets.data ?? []) as never,
    payments: ((payments.data ?? []) as { user_id: string; status: string; created_at: string; method?: string }[]).filter((p) => !adminIds.has(p.user_id)),
    days, now, ready: !ev.error,
    live: { build: (process.env.VERCEL_GIT_COMMIT_SHA || process.env.BUILD_SHA || "").slice(0, 7) || null, bundle: await liveBundle(appUrl || process.env.APP_URL || "") },
  });
}
