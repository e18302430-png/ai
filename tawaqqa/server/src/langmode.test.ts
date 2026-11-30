import { describe, expect, it } from "vitest";
import { langDirective, resolveMode } from "./langmode.js";
import { fromScribe, timestamped, mockTranscript } from "./stt.js";
import { examSpecHint } from "./prompts.js";

describe("language intelligence", () => {
  it("auto follows the material: English book + Arabic student → mixed", () => {
    expect(resolveMode("auto", "ar", "en")).toBe("mixed");
    expect(resolveMode("auto", "ar", "mixed")).toBe("mixed");
    expect(resolveMode("auto", "ar", "ar")).toBe("ar");
    expect(resolveMode("auto", "en", "en")).toBe("en");
  });
  it("an explicit choice wins; old clients keep lang as output", () => {
    expect(resolveMode("en", "ar", "ar")).toBe("en");
    expect(resolveMode(undefined, "en", "ar")).toBe("en");
  });
  it("mixed keeps exam text in English and explanations in Arabic", () => {
    const d = langDirective("mixed", "exam");
    expect(d).toMatch(/ENGLISH/);
    expect(d).toMatch(/Arabic/);
  });
  it("Azhar secondary gets its own exam format", () => {
    expect(examSpecHint("thanaweya", "الثانوية الأزهرية — علمي")).toMatch(/Azhar/);
  });
});

describe("speech-to-text helpers", () => {
  it("timestamps lines for Claude", () => {
    const t = timestamped(mockTranscript("ar"));
    expect(t.split("\n")[1]).toMatch(/^\[01:35\]/);
  });
  it("groups ElevenLabs words into segments", () => {
    const words = Array.from({ length: 60 }, (_, i) => ({ text: `w${i}`, start: i, end: i + 0.5, type: "word" }));
    const t = fromScribe({ text: "x", language_code: "ara", words });
    expect(t.segments.length).toBeGreaterThan(1);
    expect(t.segments[0].start).toBe(0);
    expect(t.language).toBe("ara");
  });
});
