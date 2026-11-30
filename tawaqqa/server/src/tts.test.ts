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

import { geminiTtsPrompt, pcmToWav, ttsProvider } from "./tts.js";
describe("gemini podcast voice", () => {
  it("wraps PCM in a valid WAV header", () => {
    const wav = pcmToWav(Buffer.alloc(48000), 24000);
    expect(wav.subarray(0, 4).toString()).toBe("RIFF");
    expect(wav.readUInt32LE(24)).toBe(24000);
    expect(wav.readUInt32LE(40)).toBe(48000);
    expect(wav.length).toBe(48044);
  });
  it("labels both speakers in the prompt", () => {
    const p = geminiTtsPrompt([{ speaker: "A", line: "أهلًا" }, { speaker: "B", line: "يلا نبدأ" }], 1);
    expect(p).toContain("Menna: أهلًا");
    expect(p).toContain("Youssef: يلا نبدأ");
  });
  it("falls back to Gemini when Azure keys are absent", () => {
    const keep = { ...process.env };
    delete process.env.AZURE_SPEECH_KEY;
    delete process.env.TTS_PROVIDER;
    process.env.GEMINI_API_KEY = "x";
    expect(ttsProvider()).toBe("gemini");
    delete process.env.GEMINI_API_KEY;
    expect(ttsProvider()).toBe(null);
    process.env = keep;
  });
});

import { resamplePcm16 } from "./tts.js";
describe("resample", () => {
  it("24k → 16k keeps duration and amplitude", () => {
    const n = 24000; const pcm = Buffer.alloc(n * 2);
    for (let i = 0; i < n; i++) pcm.writeInt16LE(Math.round(8000 * Math.sin((2 * Math.PI * 440 * i) / 24000)), i * 2);
    const out = resamplePcm16(pcm, 24000, 16000);
    expect(out.length).toBe(32000);
    let max = 0; for (let i = 0; i < out.length; i += 2) max = Math.max(max, Math.abs(out.readInt16LE(i)));
    expect(max).toBeGreaterThan(7000);
  });
});
