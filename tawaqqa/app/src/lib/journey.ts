/**
 * «إنت فين دلوقتي» — the student's whole journey in one subject, from the upload to exam-ready:
 * every station, which are done, where the student is now, and the estimated readiness.
 * The middle stations are the proven loop from nextStep.ts; readiness is route.ts's honest estimate.
 */
import { nextStep } from "./nextStep";
import { expectedScore } from "./route";
import type { SavedAnalysis } from "./types";

export interface Station { label: string; done: boolean }
export interface Journey {
  stations: Station[];
  /** Index of the first station not done (stations.length when everything is done). */
  current: number;
  /** Share of stations done, 0..100. */
  percent: number;
  /** Estimated readiness today, 0..100 (never above 90). */
  readiness: number;
}

export function journey(a: SavedAnalysis, lang: "ar" | "en", today = new Date()): Journey {
  const ar = lang === "ar";
  const step = nextStep(a, lang, today);
  const stations: Station[] = [
    { label: ar ? "رفعت موادك" : "Uploaded", done: true },
    { label: ar ? "توقّع فهمها" : "Analysed", done: true },
    ...step.path,
    { label: ar ? "جاهز للامتحان" : "Exam-ready", done: step.path.every((p) => p.done) },
  ];
  const current = stations.findIndex((s) => !s.done);
  const done = stations.filter((s) => s.done).length;
  return {
    stations,
    current: current === -1 ? stations.length : current,
    percent: Math.round((done / stations.length) * 100),
    readiness: Math.round(expectedScore(a.result.topics, a.mastery) * 100),
  };
}
