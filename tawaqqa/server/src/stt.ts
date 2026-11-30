/**
 * Speech-to-text for recorded lectures. Claude reads text/images/PDFs but not audio, so a
 * dedicated STT provider turns the recording into a timestamped transcript first; Claude
 * then turns that transcript into lecture notes (engine.lectureNotes).
 *
 * Providers (env):
 *   STT_PROVIDER=groq        STT_API_KEY=…   (whisper-large-v3 — cheap & fast, good Egyptian Arabic)
 *   STT_PROVIDER=openai      STT_API_KEY=…   (whisper-1)
 *   STT_PROVIDER=elevenlabs  STT_API_KEY=…   (scribe_v1 — strong on mixed Arabic/English)
 *   STT_BASE_URL / STT_MODEL override any OpenAI-compatible endpoint.
 * No key → demo transcript (same as MOCK_AI).
 */
export interface Segment {
  start: number; // seconds
  end: number;
  text: string;
}
export interface Transcript {
  text: string;
  language: string;
  duration: number;
  segments: Segment[];
}

export class SttError extends Error {
  constructor(public code: "stt_unconfigured" | "stt_failed" | "stt_empty", message: string) {
    super(message);
  }
}

const PRESETS: Record<string, { base: string; model: string }> = {
  groq: { base: "https://api.groq.com/openai/v1", model: "whisper-large-v3" },
  openai: { base: "https://api.openai.com/v1", model: "whisper-1" },
};

export const sttProvider = () => (process.env.STT_PROVIDER || "").toLowerCase();
export const sttConfigured = () => Boolean(process.env.STT_API_KEY && sttProvider());

/** Lecture prompt nudges Whisper toward Egyptian academic vocabulary + English terms. */
const PROMPT = "محاضرة جامعية مصرية. المصطلحات العلمية بالإنجليزي زي ما الدكتور بيقولها. Lecture with English medical, engineering and scientific terms.";

export async function transcribe(audio: Buffer, mimetype: string, filename: string, hint?: { subject?: string }): Promise<Transcript> {
  if (!sttConfigured()) throw new SttError("stt_unconfigured", "No speech-to-text provider configured");
  const provider = sttProvider();
  const blob = new Blob([new Uint8Array(audio)], { type: mimetype });
  const form = new FormData();
  let res: Response;
  try {
    if (provider === "elevenlabs") {
      form.append("file", blob, filename);
      form.append("model_id", process.env.STT_MODEL || "scribe_v1");
      form.append("timestamps_granularity", "word");
      res = await fetch(process.env.STT_BASE_URL || "https://api.elevenlabs.io/v1/speech-to-text", {
        method: "POST",
        headers: { "xi-api-key": process.env.STT_API_KEY! },
        body: form,
        signal: AbortSignal.timeout(240_000),
      });
    } else {
      const preset = PRESETS[provider] ?? PRESETS.openai;
      form.append("file", blob, filename);
      form.append("model", process.env.STT_MODEL || preset.model);
      form.append("response_format", "verbose_json");
      form.append("timestamp_granularities[]", "segment");
      form.append("prompt", `${PROMPT}${hint?.subject ? ` المادة: ${hint.subject.slice(0, 80)}` : ""}`);
      res = await fetch(`${(process.env.STT_BASE_URL || preset.base).replace(/\/$/, "")}/audio/transcriptions`, {
        method: "POST",
        headers: { authorization: `Bearer ${process.env.STT_API_KEY}` },
        body: form,
        signal: AbortSignal.timeout(240_000),
      });
    }
  } catch (e) {
    throw new SttError("stt_failed", `STT request failed: ${(e as Error).message}`);
  }
  if (!res.ok) {
    console.error("STT error", res.status, (await res.text().catch(() => "")).slice(0, 300));
    throw new SttError("stt_failed", `STT error ${res.status}`);
  }
  const data = (await res.json()) as Record<string, unknown>;
  const t = provider === "elevenlabs" ? fromScribe(data) : fromWhisper(data);
  if (t.text.trim().length < 20) throw new SttError("stt_empty", "No speech detected");
  return t;
}

function fromWhisper(d: Record<string, unknown>): Transcript {
  const segments = ((d.segments as { start: number; end: number; text: string }[]) ?? []).map((s) => ({ start: s.start, end: s.end, text: s.text.trim() }));
  return { text: String(d.text ?? ""), language: String(d.language ?? ""), duration: Number(d.duration ?? segments.at(-1)?.end ?? 0), segments };
}

/** ElevenLabs returns words; group them into ~20-second segments. */
export function fromScribe(d: Record<string, unknown>): Transcript {
  const words = ((d.words as { text: string; start: number; end: number; type?: string }[]) ?? []).filter((w) => w.type !== "spacing" && w.type !== "audio_event");
  const segments: Segment[] = [];
  for (const w of words) {
    const last = segments.at(-1);
    if (!last || w.start - last.start > 20 || /[.!?؟]$/.test(last.text) && w.start - last.start > 8) segments.push({ start: w.start, end: w.end, text: w.text });
    else {
      last.text += ` ${w.text}`;
      last.end = w.end;
    }
  }
  return { text: String(d.text ?? ""), language: String(d.language_code ?? ""), duration: segments.at(-1)?.end ?? 0, segments };
}

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Transcript as "[mm:ss] text" lines — what Claude reads, so it can cite timestamps. */
export function timestamped(t: Transcript, maxChars = 180_000): string {
  const lines = t.segments.length ? t.segments.map((s) => `[${mmss(s.start)}] ${s.text}`) : [t.text];
  return lines.join("\n").slice(0, maxChars);
}

export function mockTranscript(lang: "ar" | "en"): Transcript {
  const ar = [
    "النهارده هنكمل الفصل التالت، الـ Cell Division.",
    "خدوا بالكم، الفرق بين الـ Mitosis والـ Meiosis ده مهم جدًا وبييجي كل سنة في الامتحان.",
    "الـ Meiosis بيحصل في الخلايا التناسلية وبيدّي أربع خلايا كل واحدة فيها نص عدد الكروموسومات.",
    "الـ Crossing over بيحصل في الـ Prophase I، اكتبوها عندكم، هسألكم فيها.",
    "مثال: لو الخلية فيها 46 كروموسوم، الـ gamete هيبقى فيها 23.",
    "المرة الجاية هنبدأ الـ Genetics، اقروا الفصل الرابع.",
  ];
  const en = [
    "Today we continue chapter three, cell division.",
    "Pay attention: the difference between mitosis and meiosis is very important and comes up every year.",
    "Meiosis happens in germ cells and gives four cells, each with half the chromosome number.",
    "Crossing over happens in prophase one — write that down, I will ask about it.",
    "Example: if the cell has 46 chromosomes, the gamete has 23.",
    "Next time we start genetics; read chapter four.",
  ];
  const rows = lang === "ar" ? ar : en;
  const segments = rows.map((text, i) => ({ start: i * 95, end: i * 95 + 90, text }));
  return { text: rows.join(" "), language: lang === "ar" ? "arabic" : "english", duration: segments.at(-1)!.end, segments };
}
