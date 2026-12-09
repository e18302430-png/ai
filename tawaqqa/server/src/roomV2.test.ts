import { describe, expect, it } from "vitest";
import { heroPoints } from "./room.js";
import { pickDaily, weekKey } from "./agent/roomDaily.js";

describe("heroPoints", () => {
  it("scores answers, votes and best answers; never the asker or the AI", () => {
    const posts = [{ id: "p1", user_id: "a", solved: "r2" }];
    const replies = [
      { id: "r1", post_id: "p1", user_id: "a", votes: 3 }, // asker on own question: no points
      { id: "r2", post_id: "p1", user_id: "b", votes: 2 }, // 2 + 2 + 5
      { id: "r3", post_id: "p1", user_id: null, votes: 9 }, // AI: no points
      { id: "r4", post_id: "p1", user_id: "c", votes: 0 }, // 2
    ];
    expect(heroPoints(posts, replies)).toEqual([{ uid: "b", points: 9 }, { uid: "c", points: 2 }]);
  });
});

describe("pickDaily", () => {
  const topics = [
    { name: "التكامل", subject: "رياضة", probability: 0.9 },
    { name: "التفاضل", subject: "رياضة", probability: 0.8 },
    { name: "حاجة ضعيفة", subject: "رياضة", probability: 0.1 },
  ];
  it("skips topics used recently and weak topics", () => {
    const q = pickDaily(topics, new Set(["التكامل"]), 0)!;
    expect(q.topic).toBe("التفاضل");
    expect(q.body).toContain("التفاضل");
  });
  it("returns null when nothing is left", () => {
    expect(pickDaily(topics, new Set(["التكامل", "التفاضل"]), 3)).toBeNull();
  });
});

describe("weekKey", () => {
  it("is the Monday of the Cairo week", () => {
    expect(weekKey(new Date("2026-12-11T10:00:00Z"))).toBe("2026-12-07"); // Friday
    expect(weekKey(new Date("2026-12-07T10:00:00Z"))).toBe("2026-12-07"); // Monday
  });
});
