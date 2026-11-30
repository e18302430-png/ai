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
