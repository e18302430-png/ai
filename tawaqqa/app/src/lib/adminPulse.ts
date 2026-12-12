/**
 * Pure helpers behind the admin's first screen and the growth funnel (unit-tested): numbers that never read
 * NaN, «undefined» or «…» forever, percentages that never pass 100%, and an empty state instead of 0/0/0.
 */
import type { AdminInsights, AdminOverview } from "./api";

type Stats = NonNullable<AdminOverview["stats"]>;
export type Tone = "ok" | "hot" | "warn" | "calm";
export interface PulseTile { key: string; icon: string; label: string; value: string; sub?: string; tone: Tone; go?: "money" | "growth" | "students" }

/** «—» for a number we couldn't count (missing migration / older server), never a fake 0. */
export const num = (x: number | null | undefined) => (typeof x === "number" && Number.isFinite(x) ? x.toLocaleString("en-US") : "—");

/**
 * «النهارده في 5 ثواني»: زوار · سجّلوا · دفعوا · مستني تفعيل · مشاكل.
 * `loading` → every tile shows «…»; a failed load (no stats) → «—» everywhere (the page says why once).
 */
export function pulseTiles(s: Partial<Stats> | null | undefined, loading = false): PulseTile[] {
  const v = (x: number | null | undefined) => (loading ? "…" : num(x));
  const pending = s?.pending ?? null;
  const probs = s?.problemsToday ?? null;
  return [
    { key: "visitors", icon: "👀", label: "زوار النهارده", value: v(s?.visitorsToday), tone: "calm", go: "growth" },
    { key: "signups", icon: "✍️", label: "سجّلوا النهارده", value: v(s?.newToday), sub: !loading && s?.analysesToday ? `${num(s.analysesToday)} تحليل` : undefined, tone: "calm", go: "students" },
    { key: "paid", icon: "✅", label: "دفعوا النهارده", value: v(s?.paidToday), sub: !loading && typeof s?.revenueToday === "number" && s.revenueToday > 0 ? `${num(s.revenueToday)} ج` : undefined, tone: s?.paidToday ? "ok" : "calm", go: "money" },
    { key: "pending", icon: "⏳", label: "مستني تفعيل", value: v(pending), tone: pending ? "hot" : "calm", go: "money" },
    {
      key: "problems", icon: "🩺", label: "مشاكل النهارده", value: v(probs ? probs.students : probs === null ? null : 0),
      sub: !loading && probs && probs.students ? (probs.top ? `أكترها: ${probs.top}` : `${probs.kinds} نوع`) : !loading && probs ? "مفيش ✨" : undefined,
      tone: probs && probs.students >= 5 ? "hot" : probs && probs.students ? "warn" : "calm", go: "growth",
    },
  ];
}

const UNRECORDED = new Set(["👥 زاروا", "🔑 فتحوا التسجيل", "💳 فتحوا صفحة الدفع"]);
export interface FunnelStep { k: string; n: number; pct: number | null }
/** Share of the step before, clamped to 0–100 (a later step can't be «140%» of the one before it). */
export const stepPct = (n: number, prev: number) => (prev > 0 ? Math.max(0, Math.min(100, Math.round((n / prev) * 100))) : null);

/** Without 0026 (`ready: false`) visits / checkout opens aren't recorded: only the database-backed steps show. */
export function funnelSteps(d: Pick<AdminInsights, "funnel" | "range"> & { ready?: boolean }): { steps: FunnelStep[]; empty: boolean; leak: { from: string; to: string; lost: number; pct: number } | null } {
  const f = d.funnel ?? { since: "", visitors: d.range.visitors, opened: d.range.opened ?? 0, signups: d.range.signups, analysed: d.range.analysed };
  const raw = [
    { k: "👥 زاروا", n: f.visitors },
    ...(f.opened > 0 ? [{ k: "🔑 فتحوا التسجيل", n: f.opened }] : []),
    { k: "✍️ سجّلوا", n: f.signups },
    { k: "📤 حللوا مادة", n: f.analysed },
    ...(f.checkout !== undefined ? [{ k: "💳 فتحوا صفحة الدفع", n: f.checkout }] : []),
    ...(f.requested !== undefined ? [{ k: "📨 بعتوا دفع", n: f.requested }] : []),
    ...(f.paid !== undefined ? [{ k: "✅ اتفعّلوا", n: f.paid }] : []),
  ].filter((x) => d.ready !== false || !UNRECORDED.has(x.k)).map((x) => ({ ...x, n: Number.isFinite(x.n) ? Math.max(0, x.n) : 0 }));
  const steps = raw.map((x, i) => ({ ...x, pct: i === 0 ? null : stepPct(x.n, raw[i - 1].n) }));
  const empty = steps.every((x) => x.n === 0);
  let leak: { from: string; to: string; lost: number; pct: number } | null = null;
  for (let i = 1; i < steps.length; i++) {
    const lost = steps[i - 1].n - steps[i].n;
    if (lost > 0 && (!leak || lost > leak.lost)) leak = { from: steps[i - 1].k, to: steps[i].k, lost, pct: 100 - (steps[i].pct ?? 0) };
  }
  return { steps, empty, leak };
}

/** In the current calendar month — same month AND year (not the same month of last year). */
export function sameMonth(iso: string | null | undefined, now = new Date()): boolean {
  if (!iso) return false;
  const d = new Date(iso);
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
}
