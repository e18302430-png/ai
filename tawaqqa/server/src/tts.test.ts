import { describe, expect, it } from "vitest";
import { buildSsml, podcastKey } from "./tts.js";

describe("human-voice podcast", () => {
  it("alternates the two Egyptian voices and escapes text", () => {
    const x = buildSsml([{ speaker: "A", line: "الـ <Meiosis> & كده" }, { speaker: "B", line: "يعني إيه؟" }], 1.25);
    expect(x).toMatch(/ar-EG-SalmaNeural.*ar-EG-ShakirNeural/s);
    expect(x).toContain("&lt;Meiosis&gt; &amp;");
    expect(x).toContain('rate="25%"');
  });
  it("caches by script + speed", () => {
    const l = [{ speaker: "A" as const, line: "x" }];
    expect(podcastKey(l, 1)).toBe(podcastKey(l, 1));
    expect(podcastKey(l, 1)).not.toBe(podcastKey(l, 1.25));
  });
});
