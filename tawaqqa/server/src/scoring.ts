import type { Extraction, RankedTopic, Tier } from "./schemas.js";

/**
 * Deterministic exam-likelihood model.
 *
 * The LLM only *reads* the material (topics, emphasis, which past question maps to
 * which topic). The ranking itself is computed here, so it is explainable,
 * testable and stable between runs.
 *
 * Signals per topic (all 0..1):
 *   frequency   recency-weighted share of past exams that asked the topic
 *   marks_share recency-weighted share of exam marks spent on the topic
 *   recency     1 if asked in the newest exam, decays for older ones, 0 if never
 *   emphasis    teacher emphasis read from the lectures + student hints
 *   coverage    share of lecture material spent on the topic (normalised to max)
 *   gap_bonus   rotation effect: a recurring topic skipped in the latest exam(s)
 *               by an examiner who rotates topics is "due"
 */

export const RECENCY_DECAY = 0.7;

export const WEIGHTS_WITH_EXAMS = {
  frequency: 0.34,
  marks_share: 0.14,
  recency: 0.08,
  emphasis: 0.2,
  coverage: 0.14,
  gap_bonus: 0.1,
} as const;

/** Without past exams we can only read the teaching material. */
export const WEIGHTS_NO_EXAMS = {
  frequency: 0,
  marks_share: 0,
  recency: 0,
  emphasis: 0.55,
  coverage: 0.45,
  gap_bonus: 0,
} as const;

const clamp01 = (x: number) => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);

export function tierFor(p: number): Tier {
  if (p >= 0.75) return "very_likely";
  if (p >= 0.5) return "likely";
  if (p >= 0.3) return "possible";
  return "unlikely";
}

/** Map a 0..1 score to a probability with a logistic curve, clamped to [0.05, 0.95]. */
/** Honest ceiling: no past exams → at most 65%; fewer than 3 → at most 80% (docs/experts/26 #4). */
export function probabilityCap(examCount: number): number {
  return examCount === 0 ? 0.65 : examCount < 3 ? 0.8 : 0.95;
}

export function scoreToProbability(score: number, hasExams: boolean, examCount = hasExams ? 3 : 0): number {
  const mid = hasExams ? 0.32 : 0.4;
  const k = hasExams ? 9 : 6; // flatter curve when we have less evidence
  const p = 1 / (1 + Math.exp(-k * (score - mid)));
  return Math.round(Math.min(probabilityCap(examCount), Math.max(0.05, p)) * 100) / 100;
}

/** How much consecutive exams overlap in topics (0 = full rotation, 1 = same every year). */
export function examOverlap(exams: { topics: Set<string> }[]): number | null {
  if (exams.length < 2) return null;
  let total = 0;
  for (let i = 1; i < exams.length; i++) {
    const a = exams[i - 1].topics;
    const b = exams[i].topics;
    const union = new Set([...a, ...b]);
    if (union.size === 0) continue;
    let inter = 0;
    for (const t of a) if (b.has(t)) inter++;
    total += inter / union.size;
  }
  return total / (exams.length - 1);
}

export interface ScoreInput {
  extraction: Extraction;
  notes?: Map<string, { why: string; likely_question_forms: string[] }>;
  /** Thanaweya national exams cover almost the whole syllabus: rotation matters less, coverage more. */
  level?: "thanaweya" | "university";
}

/** Weight set for a given amount of evidence (expert review: few exams → trust material more). */
export function weightsFor(examCount: number, level: "thanaweya" | "university" = "university") {
  if (examCount === 0) return { ...WEIGHTS_NO_EXAMS };
  const w: Record<keyof typeof WEIGHTS_WITH_EXAMS, number> = { ...WEIGHTS_WITH_EXAMS };
  if (examCount < 3) {
    // Halve the history signals and move the weight to the teaching material.
    const moved = (w.frequency + w.marks_share + w.recency) / 2;
    w.frequency /= 2;
    w.marks_share /= 2;
    w.recency /= 2;
    w.emphasis += moved / 2;
    w.coverage += moved / 2;
  }
  if (level === "thanaweya") {
    const moved = w.gap_bonus / 2;
    w.gap_bonus -= moved;
    w.coverage += moved;
  }
  return w;
}

export function rankTopics({ extraction, notes, level = "university" }: ScoreInput): RankedTopic[] {
  const topicIds = new Set(extraction.topics.map((t) => t.id));

  // Oldest → newest; drop exams with no recognisable questions.
  const exams = [...extraction.past_exams]
    .sort((a, b) => a.order - b.order)
    .map((e) => {
      const marksByTopic = new Map<string, number>();
      let totalMarks = 0;
      const topics = new Set<string>();
      for (const q of e.questions) {
        const ids = q.topic_ids.filter((id) => topicIds.has(id));
        if (ids.length === 0) continue;
        const m = q.marks && q.marks > 0 ? q.marks : 1;
        totalMarks += m;
        for (const id of ids) {
          topics.add(id);
          marksByTopic.set(id, (marksByTopic.get(id) ?? 0) + m / ids.length);
        }
      }
      return { label: e.label, topics, marksByTopic, totalMarks };
    })
    .filter((e) => e.topics.size > 0);

  const n = exams.length;
  const hasExams = n > 0;
  const W = weightsFor(n, level);

  // Newest exam has weight 1, previous 0.7, then 0.49 ...
  const w = exams.map((_, i) => Math.pow(RECENCY_DECAY, n - 1 - i));
  const wSum = w.reduce((a, b) => a + b, 0) || 1;

  const overlap = examOverlap(exams);
  const rotates = overlap !== null && overlap < 0.6;

  const maxCoverage = Math.max(1e-9, ...extraction.topics.map((t) => clamp01(t.coverage)));

  const ranked = extraction.topics.map((t) => {
    let freq = 0;
    let marks = 0;
    let recency = 0;
    let timesAsked = 0;
    let lastAsked: string | null = null;
    let lastIndex = -1;

    exams.forEach((e, i) => {
      if (e.topics.has(t.id)) {
        freq += w[i];
        timesAsked++;
        lastAsked = e.label;
        lastIndex = i;
      }
      if (e.totalMarks > 0) marks += w[i] * ((e.marksByTopic.get(t.id) ?? 0) / e.totalMarks);
    });

    // Laplace-style smoothing so 1 of 1 exams is not read as "always".
    freq = (freq + 0.5 * (timesAsked > 0 ? 1 : 0.4)) / (wSum + 1);
    marks /= wSum;
    if (lastIndex >= 0) recency = Math.pow(RECENCY_DECAY, n - 1 - lastIndex);

    // Rotation: topic is a regular (asked in ≥40% of exams, ≥2 times) but was
    // skipped in the most recent exam → it is "due".
    let gap = 0;
    if (rotates && timesAsked >= 2 && timesAsked / n >= 0.4 && lastIndex < n - 1) {
      gap = Math.min(1, 0.5 + 0.25 * (n - 1 - lastIndex));
    }

    // Marks share rarely exceeds ~0.35 for a single topic; stretch it to 0..1.
    const marksNorm = clamp01(marks / 0.35);
    const coverage = clamp01(clamp01(t.coverage) / maxCoverage);
    const emphasis = clamp01(t.emphasis);

    const signals = {
      frequency: round(freq),
      marks_share: round(marksNorm),
      recency: round(recency),
      emphasis: round(emphasis),
      coverage: round(coverage),
      gap_bonus: round(gap),
    };

    const score =
      W.frequency * signals.frequency +
      W.marks_share * signals.marks_share +
      W.recency * signals.recency +
      W.emphasis * signals.emphasis +
      W.coverage * signals.coverage +
      W.gap_bonus * signals.gap_bonus;

    const probability = scoreToProbability(score, hasExams, n);
    const note = notes?.get(t.id);

    return {
      id: t.id,
      name: t.name,
      chapter: t.chapter,
      probability,
      tier: tierFor(probability),
      score: round(score),
      signals,
      times_asked: timesAsked,
      exams_seen: n,
      last_asked: lastAsked,
      emphasis_evidence: t.emphasis_evidence.slice(0, 3),
      key_points: t.key_points.slice(0, 6),
      why: note?.why ?? "",
      likely_question_forms: note?.likely_question_forms ?? [],
    } satisfies RankedTopic;
  });

  return ranked.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

export function confidenceFor(examCount: number, topicCount: number): {
  level: "low" | "medium" | "high";
  reason: { ar: string; en: string };
} {
  if (examCount === 0)
    return {
      level: "low",
      reason: {
        ar: "مفيش امتحانات سابقة مرفوعة، فالتوقع مبني على المحاضرات وتركيز المدرس بس. ارفع امتحانات قديمة لنفس المدرس عشان الدقة تعلى.",
        en: "No past exams were uploaded, so predictions rely on lecture emphasis only. Add past papers from the same teacher to improve accuracy.",
      },
    };
  if (examCount < 3 || topicCount < 4)
    return {
      level: "medium",
      reason: {
        ar: `التحليل مبني على ${examCount} امتحان سابق. كل امتحان زيادة بيحسن الدقة.`,
        en: `Based on ${examCount} past exam(s). Each extra past paper improves accuracy.`,
      },
    };
  return {
    level: "high",
    reason: {
      ar: `التحليل مبني على ${examCount} امتحانات سابقة لنفس المدرس، وده كافي لاكتشاف نمطه.`,
      en: `Based on ${examCount} past exams from the same examiner — enough to see a pattern.`,
    },
  };
}

function round(x: number) {
  return Math.round(x * 1000) / 1000;
}
