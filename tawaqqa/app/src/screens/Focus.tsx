import { FxStar } from "../ui/FxStar";
import { useEffect, useRef, useState } from "react";
import { logFocus } from "../lib/focus";
import { useT } from "../ui/context";

/**
 * «وضع التركيز» — Pomodoro timer that keeps the screen awake, survives tab sleep
 * (time is computed from timestamps), and logs minutes to progress & streaks.
 */
const PRESETS = [
  { work: 25, rest: 5 },
  { work: 45, rest: 10 },
  { work: 60, rest: 15 },
];

export function Focus({ subjects, onBack }: { subjects: string[]; onBack: () => void }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const [preset, setPreset] = useState(0);
  const [subject, setSubject] = useState(subjects[0] ?? "");
  const [mode, setMode] = useState<"work" | "rest">("work");
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [pausedLeft, setPausedLeft] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [done, setDone] = useState(0);
  const wake = useRef<{ release: () => Promise<void> } | null>(null);

  const total = (mode === "work" ? PRESETS[preset].work : PRESETS[preset].rest) * 60_000;
  const left = endsAt ? Math.max(0, endsAt - now) : pausedLeft ?? total;
  const running = !!endsAt;

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [running]);

  // Keep the screen on while focusing (supported on Android Chrome / iOS Safari 16.4+).
  useEffect(() => {
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    if (running && nav.wakeLock) nav.wakeLock.request("screen").then((w) => (wake.current = w)).catch(() => {});
    if (!running) wake.current?.release().catch(() => {});
  }, [running]);

  useEffect(() => {
    if (!running || left > 0) return;
    // Phase finished.
    setEndsAt(null);
    setPausedLeft(null);
    navigator.vibrate?.([200, 100, 200]);
    if (mode === "work") {
      logFocus(subject || null, PRESETS[preset].work);
      setDone((d) => d + 1);
      setMode("rest");
    } else setMode("work");
  }, [left, running, mode, preset, subject]);

  const start = () => setEndsAt(Date.now() + left);
  const pause = () => {
    setPausedLeft(left);
    setEndsAt(null);
  };
  const reset = () => {
    setEndsAt(null);
    setPausedLeft(null);
    setMode("work");
  };

  const mm = String(Math.floor(left / 60_000)).padStart(2, "0");
  const ss = String(Math.floor((left % 60_000) / 1000)).padStart(2, "0");
  const R = 120;
  const C = 2 * Math.PI * R;
  const frac = 1 - left / total;

  return (
    <main className={`screen stack-lg focus-screen ${mode}`}>
      <button className="link-btn" style={{ justifySelf: "start" }} onClick={onBack}>{tr("← الأدوات", "← Tools")}</button>
      <div className="focus-top">
        <h2 style={{ fontSize: 24 }}>🎧 {tr("وضع التركيز", "Focus mode")}</h2>
        <p className="muted small">{tr("ذاكر جلسة تركيز كاملة من غير موبايل، وبعدين استراحة. كل جلسة بتتحسب في تقدّمك وإنجازاتك.", "One distraction-free session, then a break. Every session counts toward your progress.")}</p>
      </div>

      <div className="seg block" role="group" style={{ maxWidth: 420, justifySelf: "center", width: "100%" }}>
        {PRESETS.map((p, i) => (
          <button key={i} aria-pressed={preset === i} disabled={running} onClick={() => { setPreset(i); reset(); }}>{p.work}/{p.rest}</button>
        ))}
      </div>
      {subjects.length > 0 && (
        <select className="input" style={{ maxWidth: 420, justifySelf: "center" }} value={subject} disabled={running} onChange={(e) => setSubject(e.target.value)}>
          {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      )}

      <div className="focus-ring">
        <svg viewBox="0 0 280 280" role="img" aria-label={`${mm}:${ss}`}>
          <circle cx="140" cy="140" r={R} fill="none" stroke="var(--sunk)" strokeWidth="14" />
          <circle cx="140" cy="140" r={R} fill="none" stroke={mode === "work" ? "url(#fg)" : "var(--s3)"} strokeWidth="14" strokeLinecap="round" strokeDasharray={`${C * frac} ${C}`} transform="rotate(-90 140 140)" />
          <defs><linearGradient id="fg" x1="0" x2="1"><stop offset="0" stopColor="#9f8bff" /><stop offset="1" stopColor="#6a4ce2" /></linearGradient></defs>
        </svg>
        <div className="focus-time">
          <b>{mm}:{ss}</b>
          <span>{mode === "work" ? tr("تركيز", "Focus") : tr("استراحة ☕", "Break ☕")}</span>
        </div>
      </div>

      <div className="row" style={{ gap: 10, justifyContent: "center" }}>
        {running ? (
          <button className="btn" onClick={pause}>{tr("إيقاف مؤقت", "Pause")}</button>
        ) : (
          <button className="btn primary focus-go" onClick={start}>{left < total ? tr("كمّل", "Resume") : mode === "work" ? tr("ابدأ التركيز", "Start focus") : tr("ابدأ الاستراحة", "Start break")}</button>
        )}
        <button className="btn" onClick={reset}>{tr("من الأول", "Reset")}</button>
      </div>
      {done > 0 && <FxStar key={done} />}
      <p className="muted small" style={{ textAlign: "center" }}>
        {done > 0 ? tr(`برافو! خلّصت ${done} جلسة النهارده 🔥`, `Great — ${done} session(s) done 🔥`) : tr("نصيحة: حط الموبايل بعيد عنك، واقفل إشعارات السوشيال.", "Tip: put your phone away and mute social notifications.")}
      </p>
    </main>
  );
}
