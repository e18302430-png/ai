/**
 * «طريق النجاح» — turns the topic ranking into decisions a student can act on:
 *
 *   1. expectedScore: an honest estimate (not a promise) of the share of the likely exam the
 *      student can answer today, from each topic's weight in the exam and their own self-rating.
 *   2. routeTo(target): the SHORTEST list of topics that lifts the estimate to the target, chosen
 *      greedily by "estimated marks gained per minute of study".
 *   3. rescuePlan(hours): when the exam is hours away, an hour-by-hour plan that spends every
 *      minute where it moves the estimate most, ending with the last-night sheet.
 *
 * Pure functions on the device: no AI cost, instant, unit-tested. The same numbers feed the UI.
 */
import { minutesFor } from "./plan";
import type { RankedTopic } from "./types";

export type Mastery = 0 | 1 | 2;
/** Chance of answering a question on the topic correctly, by self-rating (weak / ok / strong). */
export const KNOW: readonly [number, number, number] = [0.3, 0.65, 0.9];

/** How much of the likely exam a topic represents: probability of appearing × its usual marks. */
export function weightOf(t: RankedTopic): number {
  const marks = Number.isFinite(t.signals?.marks_share) ? Math.max(0, Math.min(1, t.signals.marks_share)) : 0.5;
  return Math.max(0, t.probability) * (0.4 + 0.6 * marks);
}

const total = (topics: RankedTopic[]) => topics.reduce((s, t) => s + weightOf(t), 0);

/** Estimated share (0..1) of the likely exam the student can answer now. */
export function expectedScore(topics: RankedTopic[], mastery: Record<string, Mastery>): number {
  const W = total(topics);
  if (W <= 0) return 0;
  return topics.reduce((s, t) => s + weightOf(t) * KNOW[mastery[t.id] ?? 0], 0) / W;
}

/** Best possible estimate if every topic were strong (the honest ceiling: never 100%). */
export const ceiling = () => KNOW[2];

export interface RouteStep {
  topic: RankedTopic;
  from: Mastery;
  /** Points of estimated score (0..1) this step adds. */
  gain: number;
  minutes: number;
  /** Estimated score after this step and every step before it. */
  after: number;
}
export interface Route {
  now: number;
  target: number;
  steps: RouteStep[];
  reachable: boolean;
  minutes: number;
}

/** Candidate study actions: lift each non-strong topic to strong (one session sized by plan.ts). */
function candidates(topics: RankedTopic[], mastery: Record<string, Mastery>, kind: "learn" | "review") {
  const W = total(topics);
  if (W <= 0) return [];
  return topics
    .filter((t) => (mastery[t.id] ?? 0) < 2)
    .map((t) => {
      const from = (mastery[t.id] ?? 0) as Mastery;
      // A short review session closes about half the gap; a full learning session closes all of it.
      const gain = ((weightOf(t) * (KNOW[2] - KNOW[from])) / W) * (kind === "review" ? 0.5 : 1);
      const minutes = minutesFor(t, from, kind);
      return { topic: t, from, gain, minutes, rate: gain / minutes };
    })
    .filter((c) => c.gain > 0)
    .sort((a, b) => b.rate - a.rate || b.gain - a.gain);
}

/** The shortest route (by greedy marks-per-minute) from today's estimate to `target` (0..1). */
export function routeTo(topics: RankedTopic[], mastery: Record<string, Mastery>, target: number): Route {
  const now = expectedScore(topics, mastery);
  const steps: RouteStep[] = [];
  let score = now;
  let minutes = 0;
  if (score < target) {
    for (const c of candidates(topics, mastery, "learn")) {
      score += c.gain;
      minutes += c.minutes;
      steps.push({ topic: c.topic, from: c.from, gain: c.gain, minutes: c.minutes, after: score });
      if (score >= target - 1e-9) break;
    }
  }
  return { now, target, steps, reachable: score >= target - 1e-9, minutes };
}

export interface RescueBlock {
  /** Minutes from the start of the session. */
  start: number;
  minutes: number;
  kind: "topic" | "break" | "sheet";
  topic?: RankedTopic;
  gain: number;
}
export interface Rescue {
  blocks: RescueBlock[];
  now: number;
  after: number;
  /** Topics left out on purpose because they move the estimate least. */
  skipped: RankedTopic[];
}

/**
 * Emergency plan for the last `hours`: short review sessions on the highest marks-per-minute
 * topics, a 5-minute break about every hour of study (never more than 65 minutes in a row), and the one-page sheet at the end.
 */
export function rescuePlan(topics: RankedTopic[], mastery: Record<string, Mastery>, hours: number): Rescue {
  const budget = Math.max(30, Math.round(hours * 60));
  const sheet = budget >= 60 ? 20 : 10;
  const now = expectedScore(topics, mastery);
  const blocks: RescueBlock[] = [];
  let t = 0;
  let sinceBreak = 0;
  let after = now;
  const chosen = new Set<string>();
  for (const c of candidates(topics, mastery, "review")) {
    if ((sinceBreak >= 50 || sinceBreak + c.minutes > 65) && sinceBreak > 0 && t + 5 + c.minutes <= budget - sheet) {
      blocks.push({ start: t, minutes: 5, kind: "break", gain: 0 });
      t += 5;
      sinceBreak = 0;
    }
    if (t + c.minutes > budget - sheet) continue;
    blocks.push({ start: t, minutes: c.minutes, kind: "topic", topic: c.topic, gain: c.gain });
    chosen.add(c.topic.id);
    t += c.minutes;
    sinceBreak += c.minutes;
    after += c.gain;
  }
  blocks.push({ start: t, minutes: sheet, kind: "sheet", gain: 0 });
  const skipped = topics.filter((x) => (mastery[x.id] ?? 0) < 2 && !chosen.has(x.id));
  return { blocks, now, after, skipped };
}

/** Minutes a day needed to finish `minutes` of study in `days` days (at least 1 day). */
export const perDayMinutes = (minutes: number, days: number) => Math.ceil(minutes / Math.max(1, days));
