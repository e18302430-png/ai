import { describe, expect, it } from "vitest";
import { cardsFor, dueCards, review, srsStats } from "./srs";
import type { SavedAnalysis } from "./types";

const result = {
  id: "a", topics: [
    { id: "t1", name: "Ohm", probability: 0.9, key_points: ["Ohm's law: V = IR", "Resistance unit is ohm"] },
    { id: "t2", name: "Lasers", probability: 0.2, key_points: ["Stimulated emission"] },
  ],
} as unknown as SavedAnalysis["result"];
const a = { result, mastery: {}, done: {}, examDate: "" } as SavedAnalysis;
const today = new Date(2026, 10, 30);

describe("flashcards SRS", () => {
  it("derives cards from key points, likely topics first", () => {
    const c = cardsFor(result);
    expect(c[0].topicId).toBe("t1");
    expect(c[0].front).toBe("Ohm's law");
    expect(c[0].back).toBe("V = IR");
  });
  it("knew → next box later; forgot → back to today", () => {
    const after = review(a, cardsFor(result)[0].id, true, today);
    expect(after.srs![cardsFor(result)[0].id]).toMatchObject({ box: 2, due: "2026-12-01" });
    expect(dueCards(after, today).length).toBe(2);
    const forgot = review(after, cardsFor(result)[0].id, false, today);
    expect(forgot.srs![cardsFor(result)[0].id].box).toBe(1);
    expect(dueCards(forgot, today).length).toBe(3);
    expect(srsStats(forgot).total).toBe(3);
  });
});

describe("session order", () => {
  it("a missed card goes to the end instead of coming straight back", async () => {
    const { dueCards, review } = await import("./srs");
    const a = { result: { topics: [{ id: "t1", name: "T1", probability: 0.9, key_points: [] }, { id: "t2", name: "T2", probability: 0.5, key_points: [] }], flashcards: [{ front: "1", back: "1", topic_id: "t1" }, { front: "2", back: "2", topic_id: "t1" }, { front: "3", back: "3", topic_id: "t2" }] }, srs: {} } as never;
    const first = dueCards(a)[0];
    const after = dueCards(review(a, first.id, false));
    expect(after[0].id).not.toBe(first.id);
    expect(after[after.length - 1].id).toBe(first.id);
    expect(dueCards(a).map((c) => c.topicId)).toEqual(["t1", "t2", "t1"]); // interleaved
  });
});
