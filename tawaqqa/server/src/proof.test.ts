import { describe, expect, it } from "vitest";
import { buildProof } from "./proof.js";

const topics = [{ id: "a", probability: 0.9 }, { id: "b", probability: 0.6 }, { id: "c", probability: 0.2 }];
const row = (user_id: string, ids: (string | null)[], subject = "أحياء") => ({ user_id, subject, topics, recalled: ids.map((topicId) => ({ topicId })) });

describe("prediction proof", () => {
  it("stays hidden until enough students logged enough questions", () => {
    expect(buildProof([row("u1", ["a", "b", "c", null, "a", "a", "b", "a", "c", "a", "a", "b"])]).ready).toBe(false);
  });
  it("counts a question as predicted only when it matched a topic ranked ≥ 50%", () => {
    const p = buildProof([row("u1", ["a", "b", "c", null]), row("u2", ["a", "a", "c", "b"]), row("u3", ["b", null, "c", "a"]), row("admin", ["a", "a", "a", "a"])], new Set(["admin"]));
    expect(p).toMatchObject({ ready: true, students: 3, questions: 12, hit: 7 });
    expect(p.subjects).toEqual([{ subject: "أحياء", questions: 12, hit: 7 }]);
  });
});
