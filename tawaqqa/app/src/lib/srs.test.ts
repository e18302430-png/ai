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
    expect(after.srs![cardsFor(result)[0].id]).toEqual({ box: 2, due: "2026-12-01" });
    expect(dueCards(after, today).length).toBe(2);
    const forgot = review(after, cardsFor(result)[0].id, false, today);
    expect(forgot.srs![cardsFor(result)[0].id].box).toBe(1);
    expect(dueCards(forgot, today).length).toBe(3);
    expect(srsStats(forgot).total).toBe(3);
  });
});
