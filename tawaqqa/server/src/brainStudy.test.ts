import { beforeEach, describe, expect, it, vi } from "vitest";

const store = vi.hoisted(() => new Map<string, string>());
vi.mock("./agent/aiCache.js", () => ({
  cacheGet: async (k: string) => store.get(k) ?? null,
  cachePut: async (k: string, v: string) => { store.set(k, v); },
}));
import { packKey, packToBoard, studyNext, studyList } from "./agent/brainStudy.js";
import type { AnalysisResult, Stage } from "./schemas.js";

const topic = (id: string, name: string, p: number) => ({ id, name, probability: p, key_points: [`${name} نقطة`] });
const mk = (id: string) => ({ id, meta: { subject: "فيزياء", level: "thanaweya", track: "علمي" }, course_title: "فيزياء", topics: [topic("t1", "الحث", 0.4), topic("t2", "قانون أوم", 0.9), topic("t3", "التوازي", 0.7)] }) as unknown as AnalysisResult;
const stage = (n: string): Stage => ({ explain: `${n} بيتشرح هنا. وده السطر التاني.`, example: "مثال محلول.", visual: { kind: "steps", title: "", left: "", right: "", rows: [], steps: ["اكتب المعطيات", "طبّق القانون"], everyday: "", pairs: [], cards: [] }, questions: [{ stem: "س؟", options: ["أ", "ب", "ج", "د"], answer: "أ", correct_option: 0, why: "علشان كده" }] });

describe("المخ بيذاكر (brain study)", () => {
  beforeEach(() => store.clear());

  it("studies the most likely topics first, one per call, and stops when done", async () => {
    const a = mk("A");
    const learn = vi.fn(async (t: { name: string }) => stage(t.name));
    expect(studyList(a, 2).map((t) => t.name)).toEqual(["قانون أوم", "التوازي"]);
    expect(await studyNext(a, "ar", 2, learn)).toMatchObject({ studied: "قانون أوم", done: 1, total: 2 });
    expect(await studyNext(a, "ar", 2, learn)).toMatchObject({ studied: "التوازي", done: 2, total: 2 });
    expect(await studyNext(a, "ar", 2, learn)).toMatchObject({ studied: null, done: 2 });
    expect(learn).toHaveBeenCalledTimes(2);
  });

  it("another student with the same material reuses what the brain studied (content hash, not the student)", async () => {
    const learn = vi.fn(async (t: { name: string }) => stage(t.name));
    await studyNext(mk("A"), "ar", 1, learn);
    expect(await studyNext(mk("B-other-student"), "ar", 1, learn)).toMatchObject({ studied: null, done: 1 });
    expect(learn).toHaveBeenCalledTimes(1);
    expect(packKey(mk("A"), topic("x", "قانون أوم", 1), "ar")).not.toBe(packKey(mk("A"), topic("x", "قانون أوم", 1), "en"));
  });

  it("turns a pack into a smart-board answer without AI", () => {
    const b = packToBoard(topic("t2", "قانون أوم", 0.9), stage("قانون أوم"), "ar");
    expect(b.startsWith("📋 السبورة\n# قانون أوم\n1. ")).toBe(true);
    expect(b).toContain("اكتب المعطيات");
    expect(b).toContain("💡 مثال: مثال محلول.");
    expect(b).toContain("✅ الخلاصة: قانون أوم نقطة");
    expect(b.trim().endsWith("؟")).toBe(true);
  });
});
