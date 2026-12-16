/**
 * «🎯 توقّع درجتك» — the student's likely mark in this exam, as an honest RANGE, from what they actually
 * answered (not only how they rated themselves), and exactly what to study next to raise it.
 *
 * How it works (pure, on the device, no AI call, so it costs nothing per use and needs no quota):
 *   1. Every topic starts from the student's self-rating (weak/ok/strong → KNOW in route.ts), counted as if
 *      it were PRIOR_STRENGTH answered questions. Real answers then pull it toward what really happened:
 *      question-bank answers and the 5-question «مراحل» checks on that topic (a Beta–Binomial update).
 *      Answers older than two weeks count half, so a student who improved is not held back by old misses.
 *   2. The expected mark is the exam-weighted average of those chances; a topic's weight is its chance of
 *      appearing × its usual marks (weightOf in route.ts, the same weight the rest of the app uses).
 *      With no answers at all it equals the self-rating estimate in «طريق النجاح», so the numbers agree.
 *   3. The range adds two honest uncertainties: how little we know about the student per topic (fewer
 *      answers → wider) and how sure the analysis is about the exam itself (few past papers → wider).
 *   4. «ذاكر إيه دلوقتي»: the actions that add the most expected marks per minute: learn a weak topic with
 *      the tutor, practise a half-known one, or test a topic the student never answered on.
 */
import { goalOf } from "./goal";
import { minutesFor } from "./plan";
import { KNOW, weightOf, type Mastery } from "./route";
import type { RankedTopic, SavedAnalysis } from "./types";

/** A self-rating counts as much as this many answered questions. */
export const PRIOR_STRENGTH = 4;
/** Answers older than this count for less. */
export const OLD_AFTER_DAYS = 14;
export const OLD_WEIGHT = 0.5;
/** ≈ 80% range (one-sided z for the 10th/90th percentile). */
const Z = 1.28;
/** Uncertainty about the exam itself, by the analysis' own confidence (share of the mark, 0..1). */
const EXAM_SD = { low: 0.08, medium: 0.06, high: 0.045 } as const;
/** No honest range reaches 100. */
export const MAX_HIGH = 97;
/** Chance of a right answer after a full lesson / a practice set. */
const AFTER_LEARN = 0.8;
const AFTER_PRACTICE = 0.88;
const DAY = 86_400_000;

export interface TopicEvidence {
  /** Weighted answered questions (old answers count OLD_WEIGHT). */
  n: number;
  /** Weighted right answers. */
  right: number;
  /** Raw counts, for what the student reads. */
  answered: number;
  correct: number;
}

export type StudyKind = "learn" | "practice" | "test";

export interface NextStudy {
  topic: RankedTopic;
  kind: StudyKind;
  /** Expected marks (out of 100) this action adds. */
  marks: number;
  minutes: number;
  /** The student's chance of a right answer on the topic now, 0..1. */
  chance: number;
  evidence: TopicEvidence;
}

export interface GradeBand { min: number; ar: string; en: string; tone: "top" | "good" | "pass" | "risk" }
export const BANDS: readonly GradeBand[] = [
  { min: 85, ar: "امتياز", en: "Excellent", tone: "top" },
  { min: 75, ar: "جيد جدًا", en: "Very good", tone: "good" },
  { min: 65, ar: "جيد", en: "Good", tone: "good" },
  { min: 50, ar: "مقبول", en: "Pass", tone: "pass" },
  { min: 0, ar: "في خطر", en: "At risk", tone: "risk" },
];
export const bandOf = (mark: number): GradeBand => BANDS.find((b) => mark >= b.min) ?? BANDS[BANDS.length - 1];

export interface GradePrediction {
  /** Most likely mark, 0..100. */
  mid: number;
  /** ≈ 80% range. */
  low: number;
  high: number;
  band: GradeBand;
  confidence: "low" | "medium" | "high";
  /** Raw questions answered across the subject. */
  answered: number;
  /** Share of the exam weight (0..100) backed by at least 3 real answers. */
  evidenceShare: number;
  /** What the self-ratings alone say (the «طريق النجاح» number), 0..100. */
  selfOnly: number;
  goal: number | null;
  /** The fewest next actions that reach the goal (or as close as they get). */
  toGoal: { count: number; minutes: number; after: number; reachable: boolean } | null;
  /** Best actions first. */
  next: NextStudy[];
  /** Rated «قوي» but the answers say otherwise: worth knowing before the exam. */
  overconfident: { topic: RankedTopic; answered: number; correct: number }[];
}

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const ageWeight = (iso: string | undefined, now: Date) => {
  const t = iso ? Date.parse(iso) : NaN;
  return Number.isFinite(t) && now.getTime() - t > OLD_AFTER_DAYS * DAY ? OLD_WEIGHT : 1;
};

/** Every real answer the student gave on each topic of this subject. */
export function topicEvidence(a: SavedAnalysis, now = new Date()): Map<string, TopicEvidence> {
  const out = new Map<string, TopicEvidence>();
  const add = (topicId: string, right: boolean, w: number) => {
    const e = out.get(topicId) ?? { n: 0, right: 0, answered: 0, correct: 0 };
    e.n += w;
    e.answered += 1;
    if (right) { e.right += w; e.correct += 1; }
    out.set(topicId, e);
  };
  for (const set of a.extras?.qbank ?? []) {
    const w = ageWeight(set.created_at, now);
    set.questions.forEach((q, i) => {
      const ans = set.answers?.[i];
      if (!q.topic_id || q.correct_option === null || typeof ans !== "number") return;
      add(q.topic_id, ans === q.correct_option, w);
    });
  }
  // «مراحل المهم»: the latest 5-question check per topic (wrong answers there also go to the mistakes
  // notebook as source "qbank", so the notebook is not counted again here).
  for (const [topicId, s] of Object.entries(a.extras?.stages ?? {})) {
    const total = s?.stage?.questions?.length ?? 0;
    const score = s?.last ?? s?.best;
    if (!total || typeof score !== "number") continue;
    const w = ageWeight(s.at, now);
    const right = clamp(Math.round(score), 0, total);
    for (let i = 0; i < total; i++) add(topicId, i < right, w);
  }
  return out;
}

/** Chance (0..1) of a right answer on a topic: self-rating as the prior, real answers as the evidence. */
export function topicChance(mastery: Mastery | undefined, e: TopicEvidence | undefined): { p: number; variance: number } {
  const prior = KNOW[mastery ?? 0];
  const n = e?.n ?? 0;
  const p = (PRIOR_STRENGTH * prior + (e?.right ?? 0)) / (PRIOR_STRENGTH + n);
  return { p, variance: (p * (1 - p)) / (PRIOR_STRENGTH + n + 1) };
}

function kindFor(m: Mastery | undefined, e: TopicEvidence | undefined, p: number): StudyKind {
  const answered = e?.answered ?? 0;
  const acc = answered ? (e!.correct / answered) : null;
  if ((acc !== null && answered >= 2 && acc < 0.5) || (answered === 0 && (m ?? 0) === 0)) return "learn";
  if (answered < 3) return "test";
  return p < 0.55 ? "learn" : "practice";
}

export function predictGrade(a: SavedAnalysis, now = new Date()): GradePrediction | null {
  const topics = a.result.topics ?? [];
  const W = topics.reduce((s, t) => s + weightOf(t), 0);
  if (!topics.length || W <= 0) return null;
  const mastery = a.mastery as Record<string, Mastery>;
  const ev = topicEvidence(a, now);

  let mean = 0;
  let selfOnly = 0;
  let varSum = 0;
  let backed = 0;
  let answered = 0;
  const chance = new Map<string, number>();
  for (const t of topics) {
    const w = weightOf(t);
    const e = ev.get(t.id);
    const { p, variance } = topicChance(mastery[t.id], e);
    chance.set(t.id, p);
    mean += w * p;
    selfOnly += w * KNOW[mastery[t.id] ?? 0];
    varSum += w * w * variance;
    if ((e?.answered ?? 0) >= 3) backed += w;
    answered += e?.answered ?? 0;
  }
  mean /= W;
  selfOnly /= W;
  const examSd = EXAM_SD[a.result.confidence] ?? EXAM_SD.medium;
  const sd = Math.sqrt(varSum / (W * W) + examSd * examSd);
  const mid = Math.min(MAX_HIGH, Math.round(clamp(mean, 0, 1) * 100));
  const low = Math.round(clamp(mean - Z * sd, 0, 1) * 100);
  const high = Math.min(MAX_HIGH, Math.round(clamp(mean + Z * sd, 0, 1) * 100));
  const evidenceShare = Math.round((backed / W) * 100);

  const confidence: GradePrediction["confidence"] =
    evidenceShare >= 60 && answered >= 20 && a.result.confidence !== "low" ? "high"
    : evidenceShare >= 25 || answered >= 8 ? "medium"
    : "low";

  // What to study next: expected marks per minute of the one action that fits each topic.
  const next: (NextStudy & { exact: number })[] = topics
    .map((t) => {
      const m = mastery[t.id];
      const e = ev.get(t.id);
      const p = chance.get(t.id)!;
      const kind = kindFor(m, e, p);
      const to = kind === "practice" ? AFTER_PRACTICE : AFTER_LEARN;
      // A test alone is retrieval practice: it moves the topic about half as much as practising it.
      const gain = Math.max(0, to - p) * (kind === "test" ? 0.5 : 1);
      const exact = (weightOf(t) * gain) / W * 100;
      const minutes = kind === "test" ? 10 : minutesFor(t, (m ?? 0) as Mastery, kind === "learn" ? "learn" : "review");
      return { topic: t, kind, marks: Math.max(1, Math.round(exact)), minutes, chance: p, evidence: e ?? { n: 0, right: 0, answered: 0, correct: 0 }, exact };
    })
    .filter((x) => x.exact >= 0.3)
    .sort((x, y) => y.exact / y.minutes - x.exact / x.minutes || y.exact - x.exact);

  const goal = goalOf(a);
  let toGoal: GradePrediction["toGoal"] = null;
  if (goal !== null) {
    let acc = mean * 100;
    let count = 0;
    let minutes = 0;
    for (const s of next) {
      if (acc >= goal) break;
      acc += s.exact;
      count++;
      minutes += s.minutes;
    }
    toGoal = { count, minutes, after: Math.round(Math.min(acc, MAX_HIGH)), reachable: acc >= goal - 0.5 };
  }

  const overconfident = topics
    .map((t) => ({ t, e: ev.get(t.id) }))
    .filter(({ t, e }) => mastery[t.id] === 2 && e && e.answered >= 3 && e.correct / e.answered < 0.6)
    .slice(0, 2)
    .map(({ t, e }) => ({ topic: t, answered: e!.answered, correct: e!.correct }));

  return {
    mid, low: Math.min(low, mid), high: Math.max(high, mid), band: bandOf(mid), confidence,
    answered, evidenceShare,
    selfOnly: Math.round(selfOnly * 100),
    goal, toGoal,
    next: next.map(({ exact: _e, ...s }) => s),
    overconfident,
  };
}

/** One line on what the prediction rests on, so it is never a black box. */
export function predictionBasis(g: GradePrediction, ar: boolean): string {
  if (!g.answered) return ar
    ? "مبني على تقييمك لنفسك بس. حل أسئلة على الدروس المهمة والتوقع يبقى أدق ويضيق."
    : "Based on your self-rating only. Answer questions on the key lessons and the range narrows.";
  return ar
    ? `مبني على ${g.answered} سؤال حليتهم، بيغطوا ${g.evidenceShare}% من وزن الامتحان، وعلى احتمال كل درس يجي.`
    : `Based on ${g.answered} questions you answered, covering ${g.evidenceShare}% of the exam's weight, and each lesson's chance of coming up.`;
}
