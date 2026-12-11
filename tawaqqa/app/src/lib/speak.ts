/** «🎙️ مدرّس بودكاست»: read a tutor answer aloud with the device voice (free, works offline). */

/** Text a voice can read: no markdown, emojis, links or code marks. */
export function speakable(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/^\s{0,3}(#{1,6}|>|[-*•]|\d+[.)])\s+/gm, "")
    .replace(/[*_~|#]+/g, " ")
    .replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

/**
 * Short chunks, one sentence or so each: Chrome on Android stops a long utterance after ~15 s,
 * and short chunks also let «✋» stop the voice right away.
 */
export function chunks(text: string, max = 180): string[] {
  const parts = speakable(text).split(/(?<=[.!?؟。\n])\s+|(?<=[،,؛;:])\s+(?=\S{2,})/u).map((x) => x.trim()).filter(Boolean);
  const out: string[] = [];
  for (const p of parts) {
    const last = out[out.length - 1];
    if (last && last.length + p.length + 1 <= max && !/[.!?؟]$/.test(last)) out[out.length - 1] = `${last} ${p}`;
    else if (p.length <= max) out.push(p);
    else for (let i = 0; i < p.length; i += max) out.push(p.slice(i, i + max));
  }
  return out;
}

export function arabicVoice(): SpeechSynthesisVoice | undefined {
  const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
  const all = synth?.getVoices() ?? [];
  return all.find((v) => /^ar[-_]eg/i.test(v.lang)) ?? all.find((v) => /^ar/i.test(v.lang));
}

/** Speaks the chunks one by one. Returns a stop function; onEnd runs only when it finished on its own. */
export function speakAll(text: string, opts: { rate?: number; onChunk?: (i: number, total: number) => void; onEnd?: () => void } = {}): () => void {
  const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
  if (!synth) return () => {};
  const list = chunks(text);
  let stopped = false;
  const voice = arabicVoice();
  synth.cancel();
  const next = (i: number) => {
    if (stopped) return;
    if (i >= list.length) { opts.onEnd?.(); return; }
    opts.onChunk?.(i, list.length);
    const u = new SpeechSynthesisUtterance(list[i]);
    if (voice) u.voice = voice;
    u.lang = voice?.lang ?? "ar-EG";
    u.rate = opts.rate ?? 1;
    u.onend = () => next(i + 1);
    u.onerror = () => next(i + 1);
    synth.speak(u);
  };
  next(0);
  return () => { stopped = true; synth.cancel(); };
}

/** The answer cut for the natural voice: a short first part (starts talking in seconds), then bigger ones. */
export function voiceParts(text: string, first = 220, rest = 700): string[] {
  const out: string[] = [];
  for (const c of chunks(text, first)) {
    const cap = out.length === 1 ? first : rest;
    const last = out[out.length - 1];
    if (last !== undefined && last.length + c.length + 1 <= cap) out[out.length - 1] = `${last} ${c}`;
    else out.push(c);
  }
  return out;
}

let naturalOffUntil = 0;
/** The natural voice failed (not set up / busy): use the device voice for a while instead of failing every time. */
export const naturalVoiceReady = () => Date.now() >= naturalOffUntil;

/**
 * The teacher speaks with the natural (server) voice: part 1 plays while part 2 is prepared.
 * Any failure → the rest continues with the device voice, so the student never hears silence.
 */
export function playTeacher(text: string, opts: { rate: number; audio: HTMLAudioElement; fetchPart: (t: string) => Promise<Blob>; onEnd: () => void; onLoading?: (on: boolean) => void }): () => void {
  const parts = voiceParts(text);
  const pending: (Promise<Blob> | undefined)[] = [];
  const get = (i: number) => (pending[i] ??= opts.fetchPart(parts[i]));
  const urls: string[] = [];
  let stopped = false;
  let stopDevice: (() => void) | null = null;
  const a = opts.audio;
  const run = async (i: number) => {
    if (stopped) return;
    if (i >= parts.length) { opts.onEnd(); return; }
    try {
      opts.onLoading?.(true);
      const blob = await get(i);
      if (i + 1 < parts.length) void get(i + 1).catch(() => {});
      if (stopped) return;
      opts.onLoading?.(false);
      const url = URL.createObjectURL(blob);
      urls.push(url);
      a.muted = false;
      a.src = url;
      a.playbackRate = opts.rate; // speed on the device: the same audio serves every speed
      await a.play();
      await new Promise<void>((done, fail) => { a.onended = () => done(); a.onerror = () => fail(new Error("audio")); });
      void run(i + 1);
    } catch (e) {
      if (stopped) return;
      opts.onLoading?.(false);
      const code = (e as { code?: string }).code ?? "";
      if (code !== "network") naturalOffUntil = Date.now() + (code === "tts_unconfigured" ? 3_600_000 : 600_000);
      stopDevice = speakAll(parts.slice(i).join(" "), { rate: opts.rate, onEnd: opts.onEnd });
    }
  };
  get(0).catch(() => {});
  if (parts.length > 1) get(1).catch(() => {});
  void run(0);
  return () => {
    stopped = true;
    a.pause();
    a.onended = null;
    stopDevice?.();
    setTimeout(() => urls.forEach((u) => URL.revokeObjectURL(u)), 1000);
  };
}
