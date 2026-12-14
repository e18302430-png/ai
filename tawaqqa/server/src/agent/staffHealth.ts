/**
 * «🤖 الموظفين» — one plain card per employee / automation: what it did today, and whether it's healthy
 * (✅ / ⚠️ / ⏸️) with the ONE thing to do when it isn't. Every input degrades: a missing migration is a
 * ⚠️ with the file to run, never a crash or a fake «0».
 */
import * as cloud from "../cloud.js";
import { automation, adminChats, type Automation } from "./automation.js";
import { tgConfigured } from "./telegram.js";
import { cairoDayStart } from "../limits.js";

export type RunKey = "report" | "improve" | "expiry" | "sweep" | "weekly" | "ops" | "room";
export interface StaffCard {
  key: string;
  icon: string;
  name: string;
  /** Its job in one line. */
  job: string;
  /** What it did (today / last 24 h), in plain words. */
  did: string;
  status: "ok" | "warn" | "off";
  /** When not ok: the one thing to do. */
  fix?: string;
  /** The automation switch it follows (null = always on / follows another one). */
  flag: keyof Automation | null;
  run?: RunKey;
  runLabel?: string;
  /** Where the fix lives in the panel. */
  go?: "team" | "reach" | "safety";
}

export interface StaffInput {
  now: Date;
  flags: Automation;
  /** ops_actions + ops_claims exist (0032). */
  opsReady: boolean;
  /** Newest «sweep:» claim — the bot's heartbeat. */
  lastSweep: string | null;
  /** Anyone had the app open in the last 45 minutes (presence, 0030); null = unknown. The heartbeat comes from
   *  their pings, so a quiet night is not a broken bot. */
  activeRecently?: boolean | null;
  /** ops_actions per kind, last 24 h. */
  kinds: Record<string, number>;
  team: { follow_up: { reached: number; moved: number }; sales: { reached: number; moved: number } } | null;
  tg: { configured: boolean; adminChats: number; tables: boolean; sent: Record<string, number>; lastWeekly: string | null };
  room: { ready: boolean; dailyToday: number | null };
  refundedToday: number | null;
}

const ago = (iso: string, now: Date) => {
  const m = Math.max(1, Math.round((now.getTime() - new Date(iso).getTime()) / 60_000));
  return m < 60 ? `من ${m} دقيقة` : m < 48 * 60 ? `من ${Math.round(m / 60)} ساعة` : `من ${Math.round(m / 1440)} يوم`;
};
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** The heartbeat runs every ~5 minutes while students use the app; 45 min of silence by day = something's off. */
export const SWEEP_LATE_MS = 45 * 60_000;

/** Pure (unit-tested): the cards. */
export function staffCards(x: StaffInput): StaffCard[] {
  const { flags, kinds, now } = x;
  const k = (name: string) => kinds[name] ?? 0;
  const silent = !x.lastSweep || now.getTime() - new Date(x.lastSweep).getTime() > SWEEP_LATE_MS;
  const late = silent && x.activeRecently === true;
  const asleep = silent && !late;
  const beat = (x.lastSweep ? `آخر فحص ${ago(x.lastSweep, now)}` : "لسه ماعملش ولا فحص") + (asleep && x.opsReady ? " · هيصحى مع أول طالب يفتح المنصة" : "");
  /** The ops bot's health, shared by every employee that runs inside its sweep. */
  const botState = (): Pick<StaffCard, "status" | "fix" | "go"> =>
    flags.ops_bot === false ? { status: "off", fix: "موظف الدعم متوقف — وده بيوقّف المتابعة والاشتراكات كمان. شغّله من الزرار." }
      : !x.opsReady ? { status: "warn", fix: "محتاج ملف قاعدة البيانات 0032_ops_bot_room_v2.sql يتشغّل في Supabase ← SQL Editor (مرة واحدة).", go: "safety" }
        : late ? { status: "warn", fix: `${beat}. بيصحى لوحده لما أي طالب يفتح المنصة — دوس «افحص دلوقتي» عشان يشتغل حالًا.` }
          : { status: "ok" };
  const tgState = (needAdmin: boolean): Pick<StaffCard, "status" | "fix" | "go"> | null =>
    !x.tg.configured ? { status: "warn", fix: "بوت تيليجرام مش متضبط على السيرفر (TELEGRAM_BOT_TOKEN) — شوف «📣 التواصل».", go: "reach" }
      : !x.tg.tables ? { status: "warn", fix: "محتاج ملف 0024_telegram.sql يتشغّل في Supabase.", go: "safety" }
        : needAdmin && x.tg.adminChats === 0 ? { status: "warn", fix: "اربط تيليجرام بحسابك الإداري (فوق) عشان توصلك.", go: "team" }
          : null;
  const flagOff = (f: keyof Automation, what: string): Pick<StaffCard, "status" | "fix"> | null =>
    flags[f] === false ? { status: "off", fix: `${what} متوقف — شغّله من الزرار لو عايزه.` } : null;

  const helped = k("analysis_failed") + k("problem") + k("ticket") + k("queue_answer");
  const bot = botState();
  // The employees that run inside the bot's sweep: one short line pointing up, not the same fix four times.
  const inner: Pick<StaffCard, "status" | "fix" | "go"> = bot.status === "ok" ? bot : { status: bot.status, fix: "بيشتغل جوه «موظف الدعم الفوري» — صلّحه (فوق) وده هيشتغل معاه." };
  const cards: StaffCard[] = [
    {
      key: "ops_bot", icon: "🤖", name: "موظف الدعم الفوري", flag: "ops_bot", run: "ops", runLabel: "افحص دلوقتي",
      job: "أول ما طالب يقابل مشكلة بيبعتله الحل، يرد مبدئيًا على الدعم، ويرجّع رصيد أي تحليل علّق.",
      did: helped || k("stuck_refund") || k("spike") || k("payment_wait")
        ? [helped && `ساعد ${plural(helped, "طالب", "طلاب")}`, k("stuck_refund") && `رجّع رصيد ${k("stuck_refund")} تحليل`, k("payment_wait") && `نبّهك على ${k("payment_wait")} دفع مستني`, k("spike") && `🚨 ${k("spike")} تنبيه مشكلة جماعية`].filter(Boolean).join(" · ") + ` — ${beat}`
        : `مفيش مشاكل محتاجة تدخّل آخر 24 ساعة — ${beat}`,
      ...bot,
    },
    {
      key: "follow_up", icon: "🧲", name: "موظف المتابعة", flag: null,
      job: "اللي سجّلوا ومحلّلوش أو اختفوا ← رسالة لطيفة ترجّعهم (من 10 الصبح لـ 10 بالليل، مرة كل 20 ساعة بالكتير).",
      did: `النهارده كلّم ${k("follow_up")}${x.team ? ` · آخر 7 أيام: كلّم ${x.team.follow_up.reached} واتحرك ${x.team.follow_up.moved}` : ""}`,
      ...inner,
    },
    {
      key: "sales", icon: "💳", name: "موظف الاشتراكات", flag: null,
      job: "اللي فتحوا صفحة الدفع ومادفعوش ← يسألهم إيه اللي موقفهم ويساعدهم يدفعوا.",
      did: `النهارده كلّم ${k("sales")}${x.team ? ` · آخر 7 أيام: كلّم ${x.team.sales.reached} ودفع ${x.team.sales.moved}` : ""}`,
      ...inner,
    },
    {
      key: "aftercare", icon: "🔄", name: "موظف ما بعد المشكلة", flag: null,
      job: "طالب تحليله فشل ومرجعش ← رسالة متابعة واحدة لما التحليلات ترجع تشتغل.",
      did: k("aftercare") ? `تابع مع ${plural(k("aftercare"), "طالب", "طلاب")} النهارده` : "محدش محتاج متابعة النهارده",
      ...inner,
    },
    {
      key: "admin_payment_alerts", icon: "💰", name: "إشعار الدفع الفوري", flag: "admin_payment_alerts",
      job: "أول ما طالب يبعت إيصال، توصلك صورته على تيليجرام بزرار ✅ فعّل / ❌ ارفض.",
      did: x.tg.sent.admin_payment ? `بعتلك ${x.tg.sent.admin_payment} إيصال آخر 24 ساعة` : "مفيش إيصالات جديدة آخر 24 ساعة",
      ...(flagOff("admin_payment_alerts", "إشعار الدفع") ?? tgState(true) ?? { status: "ok" }),
    },
    {
      key: "daily_admin_report", icon: "📊", name: "التقرير اليومي", flag: "daily_admin_report", run: "report", runLabel: "ابعته دلوقتي",
      job: "كل يوم الصبح على تيليجرام: زوار وطلاب وفلوس يوم امبارح، واللي مستنيك.",
      did: x.tg.sent.admin_report ? "اتبعت النهارده ✓" : "لسه مااتبعتش النهارده (بيتبعت مع تشغيلة الصبح)",
      ...(flagOff("daily_admin_report", "التقرير اليومي") ?? tgState(true) ?? { status: "ok" }),
    },
    {
      key: "weekly_improve", icon: "🔁", name: "حلقة التحسين الأسبوعية", flag: "daily_admin_report", run: "improve", runLabel: "ابعتها دلوقتي",
      job: "كل سبت الصبح على تيليجرام: ٣ حاجات بس تتصلح، من أرقام آخر ٧ أيام (أكتر مشكلة، ميزة الطلاب بيقعوا فيها، سبب الخروج، أكتر اقتراح).",
      did: x.tg.sent.admin_improve ? "اتبعتت ✓" : "بتتبعت السبت الصبح",
      ...(flagOff("daily_admin_report", "حلقة التحسين") ?? tgState(true) ?? { status: "ok" }),
    },
    {
      key: "weekly_digest", icon: "🗓️", name: "ملخص الجمعة للطلاب", flag: "weekly_digest", run: "weekly", runLabel: "ابعته دلوقتي",
      job: "كل جمعة الصبح كل طالب مربوط بتيليجرام بيوصله مؤشر استعداده وأهم درس للأسبوع.",
      did: x.tg.lastWeekly ? `آخر مرة اتبعت ${ago(x.tg.lastWeekly, now)}` : "لسه مااتبعتش (بيتبعت الجمعة الصبح)",
      ...(flagOff("weekly_digest", "ملخص الجمعة") ?? tgState(false) ?? { status: "ok" }),
    },
    {
      key: "expiry_reminders", icon: "⏳", name: "تذكير التجديد", flag: "expiry_reminders", run: "expiry", runLabel: "شغّله دلوقتي",
      job: "قبل ما اشتراك أي طالب يخلص بـ 3 أيام بيوصله تذكير لطيف.",
      did: x.tg.sent.expiry ? `فكّر ${plural(x.tg.sent.expiry, "طالب", "طلاب")} آخر 24 ساعة` : "محدش اشتراكه قرّب يخلص النهارده",
      ...(flagOff("expiry_reminders", "تذكير التجديد") ?? { status: "ok" }),
    },
    {
      key: "auto_refund_stuck", icon: "↩️", name: "رجوع الرصيد التلقائي", flag: "auto_refund_stuck", run: "sweep", runLabel: "افحص دلوقتي",
      job: "أي تحليل وقف في النص بيرجع رصيده للطالب لوحده (وموظف الدعم بيعمل كده كمان كل 5 دقايق وهو شغّال — أمان للطالب).",
      did: x.refundedToday === null ? "مقدرناش نعدّ النهارده" : x.refundedToday ? `رجّع رصيد ${x.refundedToday} تحليل النهارده` : "مفيش تحليلات وقعت النهارده",
      ...(flagOff("auto_refund_stuck", "رجوع الرصيد مع تشغيلة الصبح") ?? { status: "ok" }),
    },
    {
      key: "room_daily", icon: "🌅", name: "سؤال اليوم في أوضة الدفعة", flag: "room_daily", run: "room", runLabel: "نزّل سؤال النهارده",
      job: "كل يوم سؤال في كل أوضة فيها 3 طلاب أو أكتر، وملخص كل جمعة.",
      did: !x.room.ready ? "الأوضة لسه مقفولة" : x.room.dailyToday === null ? "مقدرناش نعدّ النهارده" : x.room.dailyToday ? `نزّل ${x.room.dailyToday} سؤال النهارده` : "لسه منزّلش سؤال النهارده (بينزل مع تشغيلة الصبح)",
      ...(flagOff("room_daily", "سؤال اليوم") ?? (!x.room.ready ? { status: "warn" as const, fix: "محتاج ملف 0031_batch_room.sql يتشغّل في Supabase.", go: "safety" as const } : { status: "ok" as const })),
    },
  ];
  return cards;
}

/** Gathers the inputs (every query tolerant) and builds the cards. */
export async function staff(now = new Date(), o: { kinds: Record<string, number>; opsReady: boolean; team: StaffInput["team"]; schema: number }): Promise<StaffCard[]> {
  const db = cloud.admin!;
  const since24 = new Date(now.getTime() - 24 * 3_600_000).toISOString();
  const dayStart = cairoDayStart(now).toISOString();
  const [flags, chats, sweepQ, tgQ, weeklyQ, roomQ, refQ] = await Promise.all([
    automation(),
    adminChats().catch(() => []),
    db.from("ops_claims").select("created_at").like("key", "sweep:%").order("created_at", { ascending: false }).limit(1),
    db.from("telegram_events").select("kind").eq("direction", "out").in("kind", ["admin_payment", "admin_report", "expiry"]).gte("created_at", since24).limit(2000),
    db.from("telegram_events").select("created_at").eq("direction", "out").eq("kind", "weekly").order("created_at", { ascending: false }).limit(1),
    o.schema >= 32 ? db.from("room_posts").select("id", { count: "exact", head: true }).eq("kind", "daily").gte("created_at", dayStart) : Promise.resolve({ count: null, error: { message: "not ready" } }),
    db.from("analysis_jobs").select("id", { count: "exact", head: true }).eq("status", "refunded").gte("updated_at", dayStart),
  ]);
  const activeQ = await db.from("presence").select("visitor", { count: "exact", head: true }).gte("last_seen", new Date(now.getTime() - SWEEP_LATE_MS).toISOString());
  const sent: Record<string, number> = {};
  for (const r of ((tgQ.data ?? []) as { kind: string }[])) sent[r.kind] = (sent[r.kind] ?? 0) + 1;
  return staffCards({
    now, flags, opsReady: o.opsReady && !sweepQ.error, kinds: o.kinds, team: o.team,
    activeRecently: activeQ.error ? null : (activeQ.count ?? 0) > 0,
    lastSweep: ((sweepQ.data ?? []) as { created_at: string }[])[0]?.created_at ?? null,
    tg: { configured: tgConfigured(), adminChats: chats.length, tables: !tgQ.error, sent, lastWeekly: ((weeklyQ.data ?? []) as { created_at: string }[])[0]?.created_at ?? null },
    room: { ready: o.schema >= 31, dailyToday: roomQ.error ? null : roomQ.count ?? 0 },
    refundedToday: refQ.error ? null : refQ.count ?? 0,
  });
}
