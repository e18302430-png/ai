import { describe, expect, it } from "vitest";
import { buildOnline } from "./agent/presence.js";

const now = new Date("2026-12-09T20:00:00Z");
const at = (secAgo: number) => new Date(now.getTime() - secAgo * 1000).toISOString();

describe("buildOnline", () => {
  it("lists who is online now: students first, one line per student, stale pings dropped", () => {
    const r = buildOnline({
      now, ready: true, last15: 1, today: 2,
      presence: [
        { visitor: "guest1", user_id: null, path: "landing", device: "mobile", started_at: at(300), last_seen: at(20) },
        { visitor: "phoneA", user_id: "u1", path: "home", device: "mobile", started_at: at(900), last_seen: at(30) },
        { visitor: "laptopA", user_id: "u1", path: "plan", device: "desktop", started_at: at(100), last_seen: at(10) },
        { visitor: "phoneB", user_id: "u2", path: "processing", device: "app", started_at: at(60), last_seen: at(50) },
        { visitor: "old", user_id: "u3", path: "home", device: "mobile", started_at: at(4000), last_seen: at(400) },
      ],
      profiles: [
        { id: "u1", full_name: "Mona", whatsapp: "010", level: "university", track: "Commerce", plan: "all", paid_until: "2027-01-01T00:00:00Z" },
        { id: "u2", full_name: "Omar", whatsapp: "011", level: "thanaweya", track: "", plan: "free", paid_until: null },
      ],
      running: ["u2"],
    });
    expect(r.now).toEqual({ total: 3, students: 2, guests: 1 });
    expect(r.rows.map((x) => x.name || x.visitor)).toEqual(["Omar", "Mona", "guest1"]); // analysing first
    expect(r.rows[1]).toMatchObject({ path: "plan", device: "desktop", plan: "paid" }); // latest device wins
    expect(r.rows[0].analysing).toBe(true);
    expect(r.last15).toBe(3); // never below "now"
    expect(r.today).toBe(3);
  });
});
