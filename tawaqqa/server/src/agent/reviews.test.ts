import { describe, expect, it } from "vitest";
import { pickTestimonials } from "./reviews.js";

const row = (id: string, user: string, at: string, comment = "توقّع فرق معايا جدًا") => ({ id, user_id: user, subject: "اشتراك توقّع", rating: 5, topics_hit: null, comment, created_at: at });

describe("pickTestimonials", () => {
  it("puts subscribers first, one review per student, first name only, no empty words", () => {
    const names = new Map([["a", "أحمد علي محمد"], ["b", "منى سامي"], ["c", ""]]);
    const out = pickTestimonials([
      row("1", "a", "2026-12-10"), row("2", "b", "2026-12-11"), row("3", "b", "2026-12-09"), row("4", "c", "2026-12-12", "  "),
    ], names, new Set(["a"]));
    expect(out.map((t) => t.id)).toEqual(["1", "2"]);
    expect(out[0]).toMatchObject({ first_name: "أحمد", subscriber: true });
    expect(out[1]).toMatchObject({ first_name: "منى", subscriber: false });
  });
});

import { reviewStats } from "./reviews.js";
describe("reviewStats", () => {
  it("is the real average, one decimal", () => {
    expect(reviewStats([{ rating: 5 }, { rating: 4 }, { rating: 5 }])).toEqual({ count: 3, avg: 4.7 });
    expect(reviewStats([])).toEqual({ count: 0, avg: 0 });
  });
});
