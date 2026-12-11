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
