/**
 * «⏳ مراحل التحليل الحقيقية»: where an analysis really is, written by the server while it works, read by the
 * app while the student waits (or after they left and came back). No made-up percentage: a stage is set only
 * when the work behind it actually happened.
 *
 * Kept in this instance (instant) and in the shared memory store (`jp|<job id>` in ai_cache) so a poll that
 * lands on another serverless instance still sees it. Best effort: a lost write only means the app keeps
 * showing the previous real stage. No new table, nothing about the student's data or credit depends on it.
 */
import { memory, type Memory } from "./engine.js";

export const STAGES = ["received", "extracting", "first_part", "remaining", "exercises", "done", "queued", "failed"] as const;
export type Stage = (typeof STAGES)[number];

export interface StageUpdate {
  stage: Stage;
  /** Reading in parts: parts read so far / all parts. */
  part?: number;
  parts?: number;
  /** «أول جزء جاهز»: the real topic names found so far (the first useful thing the student sees). */
  topics?: string[];
  /** «🔁 محاولة رقم N»: a retry from the queue (the parts already read are kept, it continues). */
  attempt?: number;
}
export interface Progress extends StageUpdate {
  uid: string;
  startedAt: number;
  at: number;
  /** Ordered: a late write never moves the student backwards. */
  seq: number;
  /** When the first useful content was ready (first part read, or the whole material read): admin «time to first result». */
  firstAt?: number;
}
export type OnStage = (u: StageUpdate) => void;

const KEY = (id: string) => `jp|${id}`;
/** Where stages are shared between instances (index.ts plugs a non-counting store); falls back to the engine memory (tests). */
export const progressStore: { store: Memory | null } = { store: null };
const shared = () => progressStore.store ?? memory.store;
const local = new Map<string, Progress>();
const rank = (s: Stage) => STAGES.indexOf(s);
const MAX_LOCAL = 500;

/** Writes the stage (never back to an earlier one, except «queued»/«failed» which end a run). */
export function setStage(id: string, uid: string, u: StageUpdate, now = Date.now()): Progress {
  const prev = local.get(id);
  const terminal = u.stage === "queued" || u.stage === "failed" || u.stage === "received";
  const back = prev && prev.uid === uid && !terminal && prev.stage !== "queued" && prev.stage !== "failed" && rank(u.stage) < rank(prev.stage);
  const p: Progress = back
    ? { ...prev, part: u.part ?? prev.part, parts: u.parts ?? prev.parts, topics: u.topics ?? prev.topics, at: now, seq: prev.seq + 1 }
    : {
        uid,
        stage: u.stage,
        part: u.part,
        parts: u.parts,
        topics: (u.topics ?? (u.stage === "received" ? undefined : prev?.topics))?.slice(0, 8).map((t) => t.slice(0, 80)),
        attempt: u.attempt ?? (prev?.uid === uid ? prev.attempt : undefined),
        startedAt: u.stage === "received" || !prev ? now : prev.startedAt,
        firstAt: (u.stage === "received" ? undefined : prev?.firstAt) ?? (u.stage === "first_part" || u.stage === "exercises" || u.stage === "done" ? now : undefined),
        at: now,
        seq: (prev?.seq ?? 0) + 1,
      };
  local.set(id, p);
  if (local.size > MAX_LOCAL) local.delete(local.keys().next().value!);
  const st = shared();
  if (st) void st.put(KEY(id), p).catch(() => {});
  return p;
}

/** The student's own job only (another student's id reads as nothing). */
// Cuts the Postgres read when the progress poll (every ~8 s per student) lands on an instance that isn't
// running the analysis: the shared stage is cached for a few seconds. Best-effort data, so a slightly stale
// stage is fine, and it saves real active-CPU/DB work under load.
const sharedCache = new Map<string, { at: number; p: Progress | null }>();
const SHARED_TTL = 3000;

export async function getStage(id: string, uid: string): Promise<Progress | null> {
  const mine = (p: Progress | undefined | null) => (p && p.uid === uid ? p : null);
  const here = mine(local.get(id));
  // The local copy is authoritative on the instance doing the work — no need to touch the shared store.
  if (here) return here;
  let stored: Progress | null = null;
  const st = shared();
  if (st) {
    const hit = sharedCache.get(id);
    if (hit && Date.now() - hit.at < SHARED_TTL) {
      stored = hit.p;
    } else {
      try {
        stored = (((await st.getMany([KEY(id)])).get(KEY(id)) as Progress | undefined) ?? null);
        if (sharedCache.size > 500) sharedCache.clear();
        sharedCache.set(id, { at: Date.now(), p: stored });
      } catch { /* the instance copy is enough */ }
    }
  }
  return mine(stored);
}

/** A callback for analyze() bound to one job (no job id → nothing is written). */
export function stageWriter(id: string | undefined, uid: string): OnStage | undefined {
  return id ? (u) => void setStage(id, uid, u) : undefined;
}

export function _resetProgress() {
  local.clear();
  progressStore.store = null;
}
