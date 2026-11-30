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

export const ttsConfigured = () => (process.env.TTS_PROVIDER || "azure") === "azure" && !!process.env.AZURE_SPEECH_KEY && !!process.env.AZURE_SPEECH_REGION;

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

export async function synthesize(lines: Line[], rate = 1): Promise<Buffer> {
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
