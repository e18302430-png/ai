import { describe, expect, it } from "vitest";
import { z } from "zod";
import { geminiAudioMime, toGeminiSchema } from "./ai-gemini.js";

describe("Gemini provider helpers", () => {
  it("converts zod JSON Schema: nullable → type array, drops $schema/additionalProperties", () => {
    const js = z.toJSONSchema(z.object({ n: z.number().nullable(), s: z.string() })) as Record<string, unknown>;
    const g = toGeminiSchema(js) as { properties: Record<string, { type: unknown }>; additionalProperties?: unknown; $schema?: unknown };
    expect(g.$schema).toBeUndefined();
    expect(g.additionalProperties).toBeUndefined();
    expect(g.properties.n.type).toEqual(["number", "null"]);
    expect(g.properties.s.type).toBe("string");
  });
  it("maps phone recordings to Gemini audio types", () => {
    expect(geminiAudioMime("audio/webm;codecs=opus")).toBe("audio/webm");
    expect(geminiAudioMime("audio/x-m4a")).toBe("audio/mp4");
    expect(geminiAudioMime("audio/amr")).toBeUndefined();
  });
});

describe("chat turns for Gemini", () => {
  it("alternates roles, starts with the user and folds a trailing user turn into the question", async () => {
    const { chatContents } = await import("./ai-gemini.js");
    const c = chatContents([{ role: "assistant", content: "hi" }, { role: "user", content: "a" }, { role: "user", content: "b" }, { role: "assistant", content: "c" }, { role: "user", content: "d" }], "q");
    expect(c.map((x) => x.role)).toEqual(["user", "model", "user"]);
    expect(c[0].parts![0].text).toBe("a\n\nb");
    expect(c[2].parts![0].text).toBe("d\n\nq");
  });
});
