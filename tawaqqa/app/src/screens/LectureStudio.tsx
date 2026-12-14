import { useEffect, useRef, useState } from "react";
import { GeneratedNote } from "../ui/GeneratedNote";
import type { MindMap } from "../lib/types";
import { podcastAudio, ApiError } from "../lib/api";
import { useT } from "../ui/context";

/* ───────── 🧠 mind map ───────── */
export function MindMapView({ map }: { map: MindMap }) {
  const { lang } = useT();
  const [open, setOpen] = useState<Set<number>>(() => new Set(map.branches.map((_, i) => i)));
  const toggle = (i: number) => setOpen((s) => { const n = new Set(s); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  return (
    <div className="mindmap" aria-label={lang === "ar" ? "خريطة ذهنية" : "Mind map"}>
      <div className="mm-center">{map.center}</div>
      <div className="mm-branches">
        {map.branches.map((b, i) => (
          <section key={i} className="mm-branch" style={{ ["--c" as string]: `var(--s${(i % 5) + 1})` }}>
            <button className="mm-label" aria-expanded={open.has(i)} onClick={() => toggle(i)}>
              <span dir="auto">{b.label}</span><i aria-hidden>{open.has(i) ? "−" : "+"}</i>
            </button>
            {open.has(i) && (
              <ul className="mm-kids">
                {b.children.map((c, k) => (
                  <li key={k}>
                    <b dir="auto">{c.label}</b>
                    {c.children.length > 0 && <div className="mm-leaves">{c.children.map((l, j) => <span key={j} dir="auto">{l}</span>)}</div>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

/* ───────── 🎧 Egyptian study podcast (device text-to-speech) ───────── */
export function PodcastPlayer({ lines, title }: { lines: { speaker: "A" | "B"; line: string }[]; title: string }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [at, setAt] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const playingRef = useRef(false);
  const generation = useRef(0);
  const guided = useRef(false);
  const [guidedMode, setGuidedMode] = useState(false);
  const [checkpoint, setCheckpoint] = useState<number | null>(null);
  // Pause on a spoken question. Long stretches without questions get a recall break.
  const stops: number[] = [];
  lines.slice(0, -1).forEach(({ line }, i) => {
    if (/[؟?]\s*$/.test(line) || i - (stops[stops.length - 1] ?? -1) >= 4) stops.push(i);
  });
  // 🎙️ Human voices (server, Azure Egyptian neural) — falls back to the device voice.
  const [human, setHuman] = useState<{ url: string; rate: number } | null>(null);
  const [humanState, setHumanState] = useState<"idle" | "loading" | "off" | "quota">("idle");
  const audio = useRef<HTMLAudioElement>(null);
  useEffect(() => () => { if (human) URL.revokeObjectURL(human.url); }, [human]);
  async function makeHuman() {
    pause();
    setHumanState("loading");
    try {
      const blob = await podcastAudio(lines, rate);
      setHuman({ url: URL.createObjectURL(blob), rate });
      setHumanState("idle");
      setTimeout(() => audio.current?.play().catch(() => {}), 50);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      setHumanState(code === "quota_exceeded" ? "quota" : "off");
    }
  }
  const lineRefs = useRef<(HTMLParagraphElement | null)[]>([]);

  useEffect(() => {
    if (!synth) return;
    const load = () => setVoices(synth.getVoices().filter((v) => v.lang.toLowerCase().startsWith("ar")));
    load();
    synth.addEventListener?.("voiceschanged", load);
    return () => {
      generation.current++;
      playingRef.current = false;
      synth.removeEventListener?.("voiceschanged", load);
      synth.cancel();
    };
  }, [synth]);

  const egyptian = voices.filter((v) => /eg/i.test(v.lang));
  const pool = egyptian.length ? [...egyptian, ...voices.filter((v) => !egyptian.includes(v))] : voices;
  const voiceFor = (sp: "A" | "B") => pool[sp === "A" ? 0 : Math.min(1, pool.length - 1)];

  function speak(i: number) {
    if (!synth || i >= lines.length) {
      setPlaying(false);
      playingRef.current = false;
      setAt(-1);
      return;
    }
    setAt(i);
    lineRefs.current[i]?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    const u = new SpeechSynthesisUtterance(lines[i].line);
    const v = voiceFor(lines[i].speaker);
    if (v) u.voice = v;
    u.lang = v?.lang ?? "ar-EG";
    u.rate = rate;
    // One voice on the device? Make the second student sound different.
    u.pitch = lines[i].speaker === "B" && pool.length < 2 ? 1.35 : 1;
    const current = generation.current;
    u.onend = () => {
      if (!playingRef.current || generation.current !== current) return;
      if (guided.current && stops.includes(i)) {
        playingRef.current = false;
        setPlaying(false);
        setAt(i + 1);
        setCheckpoint(i);
      } else speak(i + 1);
    };
    synth.speak(u);
  }
  function play(from = at < 0 ? 0 : at) {
    if (!synth) return;
    generation.current++;
    audio.current?.pause();
    synth.cancel();
    setCheckpoint(null);
    playingRef.current = true;
    setPlaying(true);
    speak(from);
  }
  function pause() {
    generation.current++;
    playingRef.current = false;
    setPlaying(false);
    synth?.cancel();
  }

  return (
    <div className="podcast stack">
      <div className="pod-head">
        <div className="pod-art" aria-hidden><span>🎧</span></div>
        <div style={{ minWidth: 0 }}>
          <b>{tr("بودكاست المحاضرة", "Lecture podcast")}</b>
          <div className="tiny muted" dir="auto">{title}</div>
          <div className="tiny muted">{tr("اسمعها في المواصلات — اتنين صحاب بيشرحوا المحاضرة بالمصري.", "Two friends explain the lecture — listen on the go.")}</div>
        </div>
      </div>
      <div className="human-voice stack" style={{ gap: 8 }}>
        {human ? (
          <audio ref={audio} className="pod-audio" controls onPlay={pause} src={human.url} preload="auto" />
        ) : (
          <button className="btn primary block" disabled={humanState === "loading"} onClick={makeHuman}>
            {humanState === "loading" ? tr("بنسجّل البودكاست بأصوات حقيقية…", "Recording with real voices…") : tr("🎙️ اسمعها بصوت بشري (منّة ويوسف)", "🎙️ Listen with human voices")}
          </button>
        )}
        {humanState === "quota" && <span className="tiny muted">{tr("خلصت البودكاستات بالصوت البشري في التجربة المجانية — المشتركين ليهم 30 في الترم. تقدر تسمع بصوت الموبايل تحت ببلاش.", "Free human-voice podcasts used — subscribers get 30 per term. Device voice below is free.")}</span>}
        {humanState === "off" && <span className="tiny muted">{tr("الصوت البشري مش متاح دلوقتي — اسمع بصوت الموبايل تحت.", "Human voice isn't available now — use the device voice below.")}</span>}
      </div>
      <span className="tiny muted">{tr("أو بصوت الموبايل (ببلاش ومن غير نت):", "Or with your device voice (free, offline):")}</span>
      <div className="row wrap" style={{ gap: 8 }}>
        {playing ? <button className="btn primary" onClick={pause}>⏸ {tr("وقّف", "Pause")}</button> : <button className="btn primary" disabled={!synth} onClick={() => play()}>▶ {at > 0 ? tr("كمّل", "Resume") : tr("شغّل", "Play")}</button>}
        <div className="seg" role="group" aria-label={tr("السرعة", "Speed")}>
          {[0.85, 1, 1.25].map((r) => <button key={r} aria-pressed={rate === r} onClick={() => setRate(r)} dir="ltr">{r}×</button>)}
        </div>
      </div>
      {synth && stops.length > 0 && <div className="card stack">
        <label><input type="checkbox" checked={guidedMode} onChange={(event) => {
          guided.current = event.target.checked;
          setGuidedMode(event.target.checked);
          if (!event.target.checked) setCheckpoint(null);
        }} /> {tr("وقّف صوت الجهاز علشان أجاوب", "Pause the device voice so I can answer")}</label>
        {checkpoint !== null && <div className="stack" role="status">
          <b>{tr("جرّب تجاوب أو تلخّص الفكرة بصوتك", "Answer or recall the idea in your own words")}</b>
          <p dir="auto">{lines[checkpoint].line}</p>
          <button className="btn primary" onClick={() => play(checkpoint + 1)}>{tr("اسمع اللي بعدها", "Hear what comes next")}</button>
        </div>}
        <details><summary>{tr("راجع وقفات المحاضرة", "Review lecture checkpoints")}</summary>
          {stops.map(i => <details key={i}><summary dir="auto">{lines[i].line}</summary>
            <p dir="auto">{lines[i + 1].line}</p>
            <button className="btn" onClick={() => play(i)}>{tr("اسمع من هنا", "Listen from here")}</button>
          </details>)}
        </details>
      </div>}
      {synth && voices.length === 0 && <span className="tiny muted">{tr("جهازك مفيهوش صوت عربي — نزّل «Google Text-to-Speech» وفعّل العربي، أو اقرا الحوار تحت.", "No Arabic voice on this device — install one, or read the script below.")}</span>}
      {!synth && <span className="tiny muted">{tr("المتصفح ده مبيدعمش القراءة بالصوت — اقرا الحوار تحت.", "This browser can't read aloud — read the script below.")}</span>}
      <div className="pod-script">
        {lines.map((l, i) => (
          <p key={i} ref={(el) => { lineRefs.current[i] = el; }} className={`pod-line ${l.speaker === "A" ? "a" : "b"} ${i === at ? "now" : ""}`} onClick={() => play(i)}>
            <span className="pod-who">{l.speaker === "A" ? tr("مِنّة", "Menna") : tr("يوسف", "Youssef")}</span>
            <span dir="auto">{l.line}</span>
          </p>
        ))}
      </div>
    </div>
  );
}

/* ───────── 🎯 quick quiz ───────── */
export function QuizBlock({ quiz }: { quiz: { question: string; options: string[]; correct: number; explanation: string }[] }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const [ans, setAns] = useState<Record<number, number>>({});
  const letters = ["A", "B", "C", "D", "E"];
  const done = Object.keys(ans).length;
  const score = quiz.filter((q, i) => ans[i] === q.correct).length;
  return (
    <div className="stack">
      <GeneratedNote />
      {done === quiz.length && (
        <div className="card stack" style={{ textAlign: "center" }}>
          <span className="score" dir="ltr" style={{ fontSize: 36 }}>{score}/{quiz.length}</span>
          <span className="small">{score === quiz.length ? tr("قفلتها! 🔥", "Perfect! 🔥") : score >= quiz.length * 0.6 ? tr("كويس — راجع اللي غلطت فيه.", "Good — review the misses.") : tr("ارجع للملخص وجرّب تاني 💪", "Back to the notes, then retry 💪")}</span>
          <button className="link-btn" onClick={() => setAns({})}>{tr("حل تاني", "Retry")}</button>
        </div>
      )}
      {quiz.map((q, i) => {
        const chosen = ans[i];
        return (
          <article key={i} className="card q">
            <span className="num">{i + 1}</span>
            <p dir="auto">{q.question}</p>
            {q.options.map((o, j) => (
              <button
                key={j}
                className={`opt ${chosen !== undefined ? (j === q.correct ? "correct" : j === chosen ? "wrong" : "") : ""}`}
                disabled={chosen !== undefined}
                onClick={() => setAns((a) => ({ ...a, [i]: j }))}
              >
                <b>{letters[j]}</b>
                <span dir="auto">{o}</span>
              </button>
            ))}
            {chosen !== undefined && <div className="answer small">{chosen === q.correct ? "✅ " : "❌ "}{q.explanation}</div>}
          </article>
        );
      })}
    </div>
  );
}

/* ───────── 🃏 flip cards ───────── */
export function CardDeck({ cards }: { cards: { front: string; back: string }[] }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const [i, setI] = useState(0);
  const [flip, setFlip] = useState(false);
  const [known, setKnown] = useState<Set<number>>(new Set());
  const c = cards[i];
  const go = (d: number) => { setFlip(false); setI((x) => (x + d + cards.length) % cards.length); };
  return (
    <div className="stack deck">
      <span className="tiny muted" style={{ textAlign: "center" }}>{tr(`${i + 1} من ${cards.length} · عرفت ${known.size}`, `${i + 1} of ${cards.length} · known ${known.size}`)}</span>
      <button className={`flip ${flip ? "on" : ""}`} onClick={() => setFlip((f) => !f)} aria-label={tr("اقلب البطاقة", "Flip card")}>
        <span dir="auto">{flip ? c.back : c.front}</span>
        <small className="muted">{flip ? tr("الإجابة", "Answer") : tr("دوس عشان تشوف الإجابة", "Tap to reveal")}</small>
      </button>
      <div className="row" style={{ gap: 8 }}>
        <button className="btn" style={{ flex: 1 }} onClick={() => go(-1)}>{tr("السابقة", "Prev")}</button>
        <button className="btn" style={{ flex: 1 }} onClick={() => { setKnown((k) => new Set(k).add(i)); go(1); }}>✅ {tr("عرفتها", "Knew it")}</button>
        <button className="btn" style={{ flex: 1 }} onClick={() => go(1)}>{tr("التالية", "Next")}</button>
      </div>
    </div>
  );
}
