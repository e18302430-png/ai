import { describe, expect, it } from "vitest";
import { verifyMcqKeys } from "./engine.js";

describe("MCQ answer-key check", () => {
  it("keeps everything in demo mode and never throws", async () => {
    process.env.MOCK_AI = "1";
    const keep = await verifyMcqKeys([{ stem: "2+2?", options: ["3", "4"], correct: 1 }, { stem: "essay", options: [], correct: null }]);
    expect([...keep]).toEqual([0, 1]);
  });
});
