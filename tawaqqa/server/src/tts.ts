/**
 * Human-sounding voices for the lecture podcast («منّة» و«يوسف» بالمصري).
 * Free to start: Azure AI Speech F0 = 0.5M neural characters / month (≈150 podcasts),
 * with real Egyptian neural voices. No key → the app falls back to the device voice.
 *
 *   TTS_PROVIDER=azure  AZURE_SPEECH_KEY=…  AZURE_SPEECH_REGION=westeurope
 *   TTS_VOICE_A=ar-EG-SalmaNeural  TTS_VOICE_B=ar-EG-ShakirNeural   (optional overrides)
 */
import { createHash } from "node:crypto";

export type Line = { speaker: "A" | "B"; line: string };

const azureReady = () => !!process.env.AZURE_SPEECH_KEY && !!process.env.AZURE_SPEECH_REGION;
/**
 * Provider order: TTS_PROVIDER if set, else Azure when its keys exist, else Gemini's native
 * two-speaker TTS (same GEMINI_API_KEY the platform already uses — no extra signup).
 */
export function ttsProvider(): "azure" | "gemini" | null {
  const want = process.env.TTS_PROVIDER;
  if (want === "azure") return azureReady() ? "azure" : null;
  if (want === "gemini") return process.env.GEMINI_API_KEY ? "gemini" : null;
  if (want === "off") return null;
  return azureReady() ? "azure" : process.env.GEMINI_API_KEY ? "gemini" : null;
}
export const ttsConfigured = () => ttsProvider() !== null;

const esc = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);

/** One SSML document, two voices taking turns, a short breath between lines. */
export function buildSsml(lines: Line[], rate = 1): string {
  const a = process.env.TTS_VOICE_A || "ar-EG-SalmaNeural";
  const b = process.env.TTS_VOICE_B || "ar-EG-ShakirNeural";
  const pct = `${Math.round((rate - 1) * 100)}%`;
  const body = lines
    .map((l) => `<voice name="${l.speaker === "A" ? a : b}"><prosody rate="${pct}">${esc(l.line)}</prosody><break time="250ms"/></voice>`)
    .join("");
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="ar-EG">${body}</speak>`;
}

/** Stable cache key: same script + speed → same audio (never pay twice for a replay). */
export const podcastKey = (lines: Line[], rate: number) => createHash("sha256").update(JSON.stringify([lines, rate])).digest("hex").slice(0, 40);

export const podcastChars = (lines: Line[]) => lines.reduce((n, l) => n + l.line.length, 0);

export interface Audio {
  buf: Buffer;
  mime: string;
  ext: "mp3" | "wav";
}
export async function synthesize(lines: Line[], rate = 1): Promise<Audio> {
  if (ttsProvider() === "gemini") return synthesizeGemini(lines, rate);
  return { buf: await synthesizeAzure(lines, rate), mime: "audio/mpeg", ext: "mp3" };
}

async function synthesizeAzure(lines: Line[], rate = 1): Promise<Buffer> {
  const region = process.env.AZURE_SPEECH_REGION!;
  const res = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
    method: "POST",
    headers: {
      "Ocp-Apim-Subscription-Key": process.env.AZURE_SPEECH_KEY!,
      "Content-Type": "application/ssml+xml",
      "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
      "User-Agent": "tawaqqa",
    },
    body: buildSsml(lines, rate),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) {
    console.error("TTS error", res.status, (await res.text().catch(() => "")).slice(0, 200));
    throw new Error(res.status === 429 ? "tts_quota" : "tts_failed");
  }
  return Buffer.from(await res.arrayBuffer());
}

/* ───────── Gemini native multi-speaker TTS ───────── */
const SPEAKER = { A: "Menna", B: "Youssef" } as const;

/** Wrap raw 16-bit little-endian mono PCM in a WAV header so every browser can play it. */
export function pcmToWav(pcm: Buffer, sampleRate: number): Buffer {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write("WAVE", 8);
  h.write("fmt ", 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); // PCM
  h.writeUInt16LE(1, 22); // mono
  h.writeUInt32LE(sampleRate, 24);
  h.writeUInt32LE(sampleRate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

/** Linear-interpolation resample of 16-bit mono PCM (speech-quality downsampling, no dependencies). */
export function resamplePcm16(pcm: Buffer, from: number, to: number): Buffer {
  if (from === to) return pcm;
  const n = Math.floor(pcm.length / 2);
  const m = Math.floor((n * to) / from);
  const out = Buffer.alloc(m * 2);
  for (let i = 0; i < m; i++) {
    const x = (i * from) / to;
    const j = Math.floor(x);
    const f = x - j;
    const a = pcm.readInt16LE(Math.min(j, n - 1) * 2);
    const b = pcm.readInt16LE(Math.min(j + 1, n - 1) * 2);
    out.writeInt16LE(Math.round(a + (b - a) * f), i * 2);
  }
  return out;
}

export function geminiTtsPrompt(lines: Line[], rate: number): string {
  const pace = rate >= 1.15 ? "at a brisk, energetic pace" : rate <= 0.85 ? "slowly and clearly" : "at a natural, lively pace";
  return [
    `Read this Egyptian Arabic study podcast aloud ${pace}. ${SPEAKER.A} and ${SPEAKER.B} are two friendly Egyptian students explaining a lesson to a friend the night before the exam: warm, curious, a little playful, Cairene accent. Do not add or skip words.`,
    "",
    ...lines.map((l) => `${SPEAKER[l.speaker]}: ${l.line}`),
  ].join("\n");
}

async function geminiChunk(lines: Line[], rate: number): Promise<{ pcm: Buffer; sampleRate: number }> {
  const { GoogleGenAI } = await import("@google/genai");
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  const res = await ai.models.generateContent({
    model: process.env.GEMINI_MODEL_TTS || "gemini-2.5-flash-preview-tts",
    contents: [{ role: "user", parts: [{ text: geminiTtsPrompt(lines, rate) }] }],
    config: {
      responseModalities: ["AUDIO"],
      speechConfig: {
        multiSpeakerVoiceConfig: {
          speakerVoiceConfigs: [
            { speaker: SPEAKER.A, voiceConfig: { prebuiltVoiceConfig: { voiceName: process.env.TTS_GEMINI_VOICE_A || "Kore" } } },
            { speaker: SPEAKER.B, voiceConfig: { prebuiltVoiceConfig: { voiceName: process.env.TTS_GEMINI_VOICE_B || "Puck" } } },
          ],
        },
      },
      httpOptions: { timeout: 240_000 },
    },
  }).catch((e: { status?: number; message?: string }) => {
    console.error("Gemini TTS error", e?.status, String(e?.message ?? e).slice(0, 200));
    throw new Error(e?.status === 429 ? "tts_quota" : "tts_failed");
  });
  const part = res.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  if (!part?.inlineData?.data) throw new Error("tts_failed");
  const mime = part.inlineData.mimeType ?? "";
  const raw = Buffer.from(part.inlineData.data, "base64");
  // Expected: audio/L16;codec=pcm;rate=24000. If the API ever returns a container format, pass it through.
  if (/wav/i.test(mime)) return { pcm: raw.subarray(44), sampleRate: raw.readUInt32LE(24) };
  const sampleRate = Number(/rate=(\d+)/.exec(mime)?.[1] ?? 24000);
  return { pcm: raw, sampleRate };
}

async function synthesizeGemini(lines: Line[], rate: number): Promise<Audio> {
  // Chunk long scripts so each request stays well inside the model's output limit and the
  // function timeout; two at a time to respect free-tier rate limits.
  const chunks: Line[][] = [];
  for (let i = 0; i < lines.length; i += 16) chunks.push(lines.slice(i, i + 16));
  const out: { pcm: Buffer; sampleRate: number }[] = new Array(chunks.length);
  for (let i = 0; i < chunks.length; i += 2) {
    const batch = await Promise.all(chunks.slice(i, i + 2).map((c) => geminiChunk(c, rate)));
    batch.forEach((b, j) => (out[i + j] = b));
  }
  const sampleRate = out[0].sampleRate;
  const gap = Buffer.alloc(Math.round(sampleRate * 0.35) * 2); // short breath between chunks
  const pcm = Buffer.concat(out.flatMap((o, i) => (i ? [gap, o.pcm] : [o.pcm])));
  // 16 kHz is plenty for speech and keeps a 10-minute podcast (~19 MB) under the 25 MB Storage limit.
  const outRate = Math.min(sampleRate, 16000);
  return { buf: pcmToWav(resamplePcm16(pcm, sampleRate, outRate), outRate), mime: "audio/wav", ext: "wav" };
}

/* ───────── «🎙️ مدرّس بودكاست»: one warm teacher voice ───────── */

/** How the teacher should sound: a real Egyptian teacher in a one-on-one podcast, not a reader. */
export function teacherPrompt(text: string, rate = 1): string {
  const pace = rate >= 1.15 ? "a little faster than usual, still clear" : rate <= 0.9 ? "slowly and clearly" : "at a natural, relaxed conversational pace";
  return [
    `Say this in Egyptian Arabic (Cairene accent) as a warm, confident, friendly teacher talking one-on-one to a student in a podcast, ${pace}.`,
    "Sound natural and human: real intonation, small pauses between ideas, a smile in the voice when encouraging, slightly slower on key terms and numbers.",
    "Pronounce English technical terms in clear English. Do not add, skip or change any words.",
    "",
    text,
  ].join("\n");
}

/** One teacher segment (short text) → audio. Azure: one Egyptian neural voice; Gemini: a single natural voice. */
export async function synthesizeTeacher(text: string, rate = 1): Promise<Audio> {
  if (ttsProvider() === "azure") {
    const voice = process.env.TTS_TEACHER_VOICE_AZURE || process.env.TTS_VOICE_B || "ar-EG-ShakirNeural";
    const pct = `${Math.round((rate - 1) * 100)}%`;
    const ssml = `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="ar-EG"><voice name="${voice}"><prosody rate="${pct}">${esc(text)}</prosody></voice></speak>`;
    const region = process.env.AZURE_SPEECH_REGION!;
    const res = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: "POST",
      headers: { "Ocp-Apim-Subscription-Key": process.env.AZURE_SPEECH_KEY!, "Content-Type": "application/ssml+xml", "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3", "User-Agent": "tawaqqa" },
      body: ssml,
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) throw new Error(res.status === 429 ? "tts_quota" : "tts_failed");
    return { buf: Buffer.from(await res.arrayBuffer()), mime: "audio/mpeg", ext: "mp3" };
  }
  const { GoogleGenAI } = await import("@google/genai");
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  const res = await ai.models.generateContent({
    model: process.env.GEMINI_MODEL_TTS || "gemini-2.5-flash-preview-tts",
    contents: [{ role: "user", parts: [{ text: teacherPrompt(text, rate) }] }],
    config: {
      responseModalities: ["AUDIO"],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: process.env.TTS_TEACHER_VOICE || "Charon" } } },
      httpOptions: { timeout: 90_000 },
    },
  }).catch((e: { status?: number; message?: string }) => {
    console.error("teacher TTS error", e?.status, String(e?.message ?? e).slice(0, 200));
    throw new Error(e?.status === 429 ? "tts_quota" : "tts_failed");
  });
  const part = res.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  if (!part?.inlineData?.data) throw new Error("tts_failed");
  const mime = part.inlineData.mimeType ?? "";
  const raw = Buffer.from(part.inlineData.data, "base64");
  const isWav = /wav/i.test(mime);
  const sampleRate = isWav ? raw.readUInt32LE(24) : Number(/rate=(\d+)/.exec(mime)?.[1] ?? 24000);
  const pcm = isWav ? raw.subarray(44) : raw;
  // 22 kHz keeps the voice crisp and a 30-second part under ~1.4 MB.
  const outRate = Math.min(sampleRate, 22050);
  return { buf: pcmToWav(resamplePcm16(pcm, sampleRate, outRate), outRate), mime: "audio/wav", ext: "wav" };
}
