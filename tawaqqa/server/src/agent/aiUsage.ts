/**
 * «⚡ سعة الذكاء الاصطناعي» — every AI request is counted per provider per Cairo day (table ai_usage, 0035),
 * and compared with roughly how many requests each free provider gives a day.
 *
 * The daily numbers below are ESTIMATES of the free tiers (they change without notice): the card says so,
 * and learns the real limit when a provider runs out today (it was resting after N answers → N is its cap).
 */

/** Rough free requests a day per provider (key = chain provider name, plus gemini / claude / cache). */
export const FREE_PER_DAY: Record<string, number> = {
  gemini: 500, groq: 1000, cerebras: 1000, mistral: 1000, openrouter: 50, nvidia: 1000, sambanova: 500,
  cloudflare: 300, ovh: 1000, huggingface: 100, zai: 1000, typhoon: 2000, cohere: 30, together: 200, github: 300,
};
/** Not capacity: answered from our own memory, or paid. */
const NOT_FREE = new Set(["cache", "claude", "deepseek", "openai", "xai", "fireworks", "custom"]);

export type UsageRow = { day: string; provider: string; ok: number; fail: number };
export type ProviderNow = { name: string; label: string; resting: boolean; restSeconds: number; lastError: string | null };
export type AiCapacity = {
  ready: boolean;
  today: { ok: number; fail: number; cache: number; paid: number };
  capacity: number;
  used: number;
  pct: number;
  /** At today's pace, how many requests by midnight (null early in the day). */
  projected: number | null;
  students: number;
  perStudent: number | null;
  /** About how many more active students today's free capacity can take. */
  roomFor: number | null;
  level: "ok" | "warn" | "bad";
  advice: string;
  providers: { name: string; label: string; ok: number; fail: number; est: number | null; out: boolean; note: string | null }[];
  days: { day: string; ok: number; fail: number; cache: number }[];
};

const label = (name: string, live: ProviderNow[]) => live.find((p) => p.name === name)?.label ?? ({ gemini: "Gemini (جوجل)", cache: "💾 من الذاكرة (مجاني)", claude: "Claude (مدفوع)" } as Record<string, string>)[name] ?? name;

export function aiCapacity(rows: UsageRow[], live: ProviderNow[], o: { today: string; geminiOn: boolean; students: number; minutesIntoDay: number }): AiCapacity {
  const todayRows = rows.filter((r) => r.day === o.today);
  const get = (n: string) => todayRows.find((r) => r.provider === n) ?? { day: o.today, provider: n, ok: 0, fail: 0 };
  const names = [...new Set([...(o.geminiOn ? ["gemini"] : []), ...live.map((p) => p.name), ...todayRows.map((r) => r.provider)])];
  const providers = names.map((name) => {
    const r = get(name);
    const p = live.find((x) => x.name === name);
    const free = !NOT_FREE.has(name);
    // Ran out today (resting on a «busy/quota» error after answering some): what it answered is its real cap.
    const out = !!p?.resting && /429|quota|busy|limit/i.test(p.lastError ?? "") && r.ok > 0;
    const badKey = !!p && /401|403|bad key/i.test(p.lastError ?? "");
    const est = !free || badKey ? null : out ? r.ok : FREE_PER_DAY[name] ?? 200;
    const note = badKey ? "🔑 المفتاح مش شغال — مش داخل في الحساب" : out ? `خلص رصيده النهارده بعد ${r.ok} طلب` : p?.resting ? `مستريح ${Math.ceil(p.restSeconds / 60)} دقيقة` : null;
    return { name, label: label(name, live), ok: r.ok, fail: r.fail, est, out, note };
  }).sort((a, b) => b.ok - a.ok || (b.est ?? 0) - (a.est ?? 0));
  const free = providers.filter((p) => !NOT_FREE.has(p.name));
  const capacity = free.reduce((s, p) => s + (p.est ?? 0), 0);
  const used = free.reduce((s, p) => s + p.ok, 0);
  const pct = capacity ? Math.min(100, Math.round((used / capacity) * 100)) : 0;
  const projected = o.minutesIntoDay >= 120 ? Math.round((used / o.minutesIntoDay) * 1440) : null;
  const perStudent = o.students > 0 && used > 0 ? Math.max(1, Math.round(used / o.students)) : null;
  const roomFor = perStudent ? Math.max(0, Math.floor((capacity - used) / perStudent)) : null;
  const level: AiCapacity["level"] = pct >= 85 || (projected !== null && projected > capacity) ? "bad" : pct >= 60 || (projected !== null && projected > capacity * 0.8) ? "warn" : "ok";
  const advice = level === "bad"
    ? "🔴 قربنا نخلّص المجاني النهارده — الطلاب ممكن يشوفوا «ضغط، جرّب كمان شوية». وقت ما الاشتراكات تسمح: جزء من فلوس المشتركين لمفتاح مدفوع رخيص للمشتركين بس."
    : level === "warn"
      ? "🟠 استهلاك عالي النهارده — لو الزيادة دي بقت كل يوم، ابدأ تجهّز مفتاح مدفوع رخيص للمشتركين من فلوس الاشتراكات."
      : "🟢 المجاني مكفّينا بزيادة — مفيش حاجة تعملها.";
  const byDay = new Map<string, { day: string; ok: number; fail: number; cache: number }>();
  for (const r of rows) {
    const d = byDay.get(r.day) ?? { day: r.day, ok: 0, fail: 0, cache: 0 };
    if (r.provider === "cache") d.cache += r.ok; else { d.ok += r.ok; d.fail += r.fail; }
    byDay.set(r.day, d);
  }
  return {
    ready: true,
    today: { ok: used, fail: free.reduce((s, p) => s + p.fail, 0), cache: get("cache").ok, paid: providers.filter((p) => NOT_FREE.has(p.name) && p.name !== "cache").reduce((s, p) => s + p.ok, 0) },
    capacity, used, pct, projected, students: o.students, perStudent, roomFor, level, advice,
    providers,
    days: [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day)),
  };
}
