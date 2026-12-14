import { useEffect, useRef, useState } from "react";
import { lectureSeconds } from "../lib/lectureTime";
import { prepareDocument, lectureFromAudio, lectureFromDocs, MAX_AUDIO_MB, ApiError } from "../lib/api";
import type { LectureResult, Mode } from "../lib/types";
import { MindMapView, PodcastPlayer, QuizBlock, CardDeck } from "./LectureStudio";
import { useT } from "../ui/context";
import { trackStep } from "../lib/track";

/**
 * «سجّل المحاضرة» — record the lecture on the phone (or upload a WhatsApp voice note / recorder
 * file) → speech-to-text → notes with every moment the lecturer said «مهم / هييجي في الامتحان»,
 * with timestamps. The result can feed the prediction analysis as lecture material.
 */

// 32 kbps mono opus ≈ 14 MB/hour; roll over to a new part before the 25 MB STT limit.
const BITRATE = 32_000;
const PART_SECONDS = 95 * 60;

const EXT_TYPES: Record<string, string> = { ogg: "audio/ogg", opus: "audio/ogg", oga: "audio/ogg", m4a: "audio/mp4", mp4: "audio/mp4", aac: "audio/aac", mp3: "audio/mpeg", wav: "audio/wav", webm: "audio/webm", amr: "audio/amr", "3gp": "audio/3gpp", flac: "audio/flac" };

/** WhatsApp/Android often hand us files with an empty or odd type — infer it from the extension. */
export function normalizeAudio(f: File): File {
  const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
  const type = f.type && f.type.startsWith("audio/") ? f.type.split(";")[0] : EXT_TYPES[ext];
  if (!type || type === f.type) return f;
  return new File([f], f.name, { type });
}

function pickMime(): string {
  const options = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"];
  if (typeof MediaRecorder === "undefined") return "";
  return options.find((m) => MediaRecorder.isTypeSupported?.(m)) ?? "";
}

const clock = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
  const s = String(Math.floor(sec % 60)).padStart(2, "0");
  return h ? `${h}:${m}:${s}` : `${m}:${s}`;
};

export function LectureRecorder(props: {
  subject: string;
  level: "thanaweya" | "university";
  track: string;
  mode: Mode;
  /** The subject's map topics — each «مهم» moment comes back tied to one of them. */
  topics?: { id: string; name: string }[];
  onDone: (r: LectureResult) => void;
  onUpgrade?: () => void;
  compact?: boolean;
}) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const [consent, setConsent] = useState(false);
  const [recording, setRecording] = useState(false);
  const [paused, setPaused] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [parts, setParts] = useState<File[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [level, setLevel] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const partStart = useRef(0);
  const wake = useRef<{ release: () => Promise<void> } | null>(null);
  const meter = useRef<{ ctx: AudioContext; raf: number } | null>(null);
  const pick = useRef<HTMLInputElement>(null);
  const docs = useRef<HTMLInputElement>(null);
  const supported = typeof window !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";

  useEffect(() => () => stopAll(), []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!recording || paused) return;
    const id = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(id);
  }, [recording, paused]);

  useEffect(() => {
    if (recording && elapsed - partStart.current >= PART_SECONDS) rollPart();
  }, [elapsed, recording]); // eslint-disable-line react-hooks/exhaustive-deps

  function stopAll() {
    stream.current?.getTracks().forEach((t) => t.stop());
    if (meter.current) {
      cancelAnimationFrame(meter.current.raf);
      meter.current.ctx.close().catch(() => {});
      meter.current = null;
    }
    wake.current?.release().catch(() => {});
    wake.current = null;
  }

  function newRecorder(s: MediaStream) {
    const mime = pickMime();
    const r = new MediaRecorder(s, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: BITRATE });
    chunks.current = [];
    r.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    r.onstop = () => {
      const type = (r.mimeType || mime || "audio/webm").split(";")[0];
      const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
      const blob = new Blob(chunks.current, { type });
      if (blob.size > 2000) setParts((p) => [...p, new File([blob], `lecture-${p.length + 1}.${ext}`, { type })]);
    };
    r.start(10_000);
    rec.current = r;
  }

  function rollPart() {
    if (!rec.current || !stream.current) return;
    rec.current.stop();
    partStart.current = elapsed;
    newRecorder(stream.current);
  }

  async function start() {
    setErr(null);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      stream.current = s;
      newRecorder(s);
      setRecording(true);
      setPaused(false);
      setElapsed(0);
      partStart.current = 0;
      try {
        wake.current = await (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request("screen") ?? null;
      } catch {
        /* not supported — we warn in the UI */
      }
      try {
        const ctx = new AudioContext();
        const an = ctx.createAnalyser();
        an.fftSize = 256;
        ctx.createMediaStreamSource(s).connect(an);
        const buf = new Uint8Array(an.frequencyBinCount);
        const loop = () => {
          an.getByteTimeDomainData(buf);
          let peak = 0;
          for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
          setLevel(peak / 128);
          meter.current!.raf = requestAnimationFrame(loop);
        };
        meter.current = { ctx, raf: requestAnimationFrame(loop) };
      } catch {
        /* meter is cosmetic */
      }
    } catch {
      setErr(tr("محتاجين إذن الميكروفون. اسمح للمتصفح يستخدم الميكروفون وجرّب تاني.", "Microphone permission is needed."));
    }
  }

  function stop() {
    rec.current?.stop();
    rec.current = null;
    setRecording(false);
    setPaused(false);
    stopAll();
  }

  function togglePause() {
    if (!rec.current) return;
    if (paused) rec.current.resume();
    else rec.current.pause();
    setPaused(!paused);
  }

  function addFiles(list: FileList | null) {
    setErr(null);
    const files = Array.from(list ?? []).map(normalizeAudio);
    const big = files.find((f) => f.size > MAX_AUDIO_MB * 1024 * 1024);
    if (big) return setErr(tr(`الملف «${big.name}» أكبر من ${MAX_AUDIO_MB} ميجا. قسّمه لأجزاء (ساعة ونص لكل جزء) أو سجّل من هنا — التسجيل بيتقسم لوحده.`, `"${big.name}" is over ${MAX_AUDIO_MB} MB — split it into parts.`));
    const bad = files.find((f) => !f.type.startsWith("audio/") && !f.type.startsWith("video/"));
    if (bad) return setErr(tr("ده مش ملف صوت. ارفع تسجيل (ogg، m4a، mp3، wav) أو فويس واتساب.", "That isn't an audio file."));
    setParts((p) => [...p, ...files].slice(0, 6));
  }

  useEffect(() => { trackStep("studio", "open"); }, []);
  async function fromDocs(list: FileList | null) {
    if (!list?.length) return;
    trackStep("studio", "start");
    setErr(null);
    setBusy(tr("بنجهّز الملفات…", "Preparing files…"));
    try {
      const files = await Promise.all(Array.from(list).slice(0, 20).map((file) => prepareDocument(file)));
      setBusy(tr("بنرفع الملفات ونحلّل المحاضرة…", "Uploading files and analysing the lecture…"));
      props.onDone(await lectureFromDocs(files, { subject: props.subject, level: props.level, track: props.track, lang: props.mode, topics: props.topics }));
      trackStep("studio", "done");
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      setErr(code === "quota_exceeded" ? tr("خلص رصيد تحليل الملفات.", "Your file-analysis quota is used up.")
        : code === "image_convert" ? tr("المتصفح ما قدرش يحوّل الصورة. جرّب لقطة شاشة للصورة وارفعها.", "Your browser couldn't convert this photo. Try uploading a screenshot of it.")
        : code === "unsupported_type" ? tr("صيغة الملف غير مدعومة. اختار PDF أو صورة JPG أو PNG أو WebP.", "Choose a PDF, JPG, PNG, or WebP file.")
        : code === "too_large" ? tr("الملفات أكبر من الحد المسموح. لو ده كتاب، استخدم «حلّل كتاب PDF» من الرئيسية.", "The files exceed the upload limit. For a textbook, use Analyse a textbook on Home.")
        : code === "upload_failed" || code === "missing_file" || code === "network" ? tr("الملف ما وصلش للتحليل. اتأكد من الاتصال وجرّب رفعه تاني.", "The file didn't reach analysis. Check the connection and upload it again.")
        : code === "rate_limited" || code === "upstream" ? tr("خدمة تحليل المحاضرات مشغولة أو مش متاحة دلوقتي. جرّب نفس الملف بعد شوية.", "Lecture analysis is busy or unavailable. Try the same file again shortly.")
        : code === "unreadable" ? tr("تعذّرت قراءة الملف. لو صورة، جرّب قص الجزء المهم وخليه واضح.", "The file couldn't be read. For a photo, crop to the relevant section and check legibility.")
        : tr("تحليل المحاضرة ما كملش. جرّب مرة تانية.", "Lecture analysis didn't finish. Try again."));
      if (code === "quota_exceeded") props.onUpgrade?.();
    } finally {
      setBusy(null);
    }
  }

  async function process() {
    setErr(null);
    trackStep("studio", "start");
    for (let i = 0; i < parts.length; i++) {
      setBusy(parts.length > 1 ? tr(`بنكتب الجزء ${i + 1} من ${parts.length}…`, `Transcribing part ${i + 1}/${parts.length}…`) : tr("بنسمع المحاضرة ونكتبها…", "Listening and transcribing…"));
      try {
        const r = await lectureFromAudio(parts[i], { subject: props.subject, level: props.level, track: props.track, lang: props.mode, consent: true, topics: props.topics });
        props.onDone(r);
        trackStep("studio", "done");
        setParts((p) => p.slice(1));
      } catch (e) {
        const code = e instanceof ApiError ? e.code : "";
        setErr(
          code === "quota_exceeded"
            ? tr("خلص تسجيل المحاضرات في التجربة المجانية. المشتركين بيفرّغوا 40 محاضرة في الترم.", "Free lecture used. Subscribers get 40 per term.")
            : code === "stt_unconfigured"
              ? tr("خدمة تحويل الصوت لنص لسه مش متفعّلة على المنصة.", "Speech-to-text isn't enabled yet.")
              : code === "unreadable"
                ? tr("مسمعناش كلام واضح في التسجيل. قرّب الموبايل من الدكتور أو من السماعة.", "No clear speech found in the recording.")
                : tr("حصلت مشكلة وإحنا بنفرّغ التسجيل. جرّب تاني.", "Something went wrong — try again."),
        );
        if (code === "quota_exceeded") props.onUpgrade?.();
        break;
      }
    }
    setBusy(null);
  }

  return (
    <div className="lecture-rec stack">
      {!recording && (
        <label className="check">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          <span>{tr("(للتسجيل الصوتي) الدكتور/المدرس موافق على تسجيل المحاضرة، والتسجيل لمذاكرتي أنا بس.", "(For recordings) the lecturer allows recording, and it's for my own study only.")}</span>
        </label>
      )}

      {recording ? (
        <div className="rec-live">
          <span className={`rec-dot ${paused ? "paused" : ""}`} aria-hidden />
          <b className="rec-clock" dir="ltr">{clock(elapsed)}</b>
          <span className="rec-meter" aria-hidden><i style={{ transform: `scaleX(${paused ? 0 : Math.min(1, level * 2.5)})` }} /></span>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn" onClick={togglePause}>{paused ? tr("كمّل", "Resume") : tr("وقفة", "Pause")}</button>
            <button className="btn primary" onClick={stop}>{tr("خلّص التسجيل", "Stop")}</button>
          </div>
          <span className="tiny muted">{tr("سيب الصفحة دي مفتوحة والشاشة منورة طول المحاضرة. المحاضرات الطويلة بتتقسم لأجزاء لوحدها.", "Keep this page open with the screen on. Long lectures split into parts automatically.")}</span>
        </div>
      ) : (
        <div className="row wrap" style={{ gap: 8 }}>
          <button className="btn rec-btn" style={{ flex: "1 1 160px" }} disabled={!consent || !supported || !!busy} onClick={start}>🎙️ {tr("سجّل المحاضرة", "Record lecture")}</button>
          <button className="btn" style={{ flex: "1 1 160px" }} disabled={!consent || !!busy} onClick={() => pick.current?.click()}>🎧 {tr("ارفع تسجيل / فويس", "Upload a recording")}</button>
          {!props.compact && <button className="btn" style={{ flex: "1 1 160px" }} disabled={!!busy} onClick={() => docs.current?.click()}>📄 {tr("PDF أو صور المحاضرة", "Lecture PDF / photos")}</button>}
        </div>
      )}
      {!supported && !recording && <span className="tiny muted">{tr("المتصفح ده مبيدعمش التسجيل — سجّل من مسجّل الموبايل وارفع الملف.", "This browser can't record — use your phone's recorder and upload.")}</span>}
      <input ref={docs} type="file" accept="application/pdf,image/*" multiple hidden onChange={(e) => { fromDocs(e.target.files); e.target.value = ""; }} />
      {busy && parts.length === 0 && <div className="banner small studio-busy">⏳ {busy}</div>}
      <input ref={pick} type="file" accept="audio/*,.ogg,.opus,.m4a,.mp3,.wav,.aac,.amr,.webm" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />

      {parts.length > 0 && !recording && (
        <div className="stack" style={{ gap: 6 }}>
          {parts.map((p, i) => (
            <div key={i} className="row between small rec-part">
              <span>🎵 {p.name} · {(p.size / 1024 / 1024).toFixed(1)} MB</span>
              {!busy && <button className="link-btn" onClick={() => setParts((x) => x.filter((_, k) => k !== i))}>{tr("شيل", "Remove")}</button>}
            </div>
          ))}
          <button className="btn primary" disabled={!!busy} onClick={process}>{busy ?? tr("حوّلها لملخص وأهم النقط", "Turn it into notes")}</button>
        </div>
      )}
      {!props.compact && !recording && parts.length === 0 && (
        <span className="tiny muted">{tr(`لحد ${MAX_AUDIO_MB} ميجا للملف (حوالي ساعة ونص). بنمسح التسجيل من عندنا أول ما نفرّغه.`, `Up to ${MAX_AUDIO_MB} MB per file (~90 min). We delete the audio right after transcribing.`)}</span>
      )}
      {err && <div className="error small">{err}</div>}
    </div>
  );
}

type StudioTab = "notes" | "map" | "cards" | "quiz" | "podcast" | "questions" | "transcript";

/** «استوديو المحاضرة» — one lecture, every way to learn it. */
export function LectureView({ r, onUse }: { r: LectureResult; onUse?: () => void }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const n = r.notes;
  const [tab, setTab] = useState<StudioTab>("notes");
  const [depth, setDepth] = useState<"brief" | "summary" | "full">("full");
  const [audioUrl, setAudioUrl] = useState("");
  const [playbackError, setPlaybackError] = useState("");
  const player = useRef<HTMLAudioElement>(null);
  useEffect(() => () => { if (audioUrl) URL.revokeObjectURL(audioUrl); }, [audioUrl]);
  async function playAt(seconds: number) {
    const audio = player.current;
    if (!audio) return;
    try {
      if (!Number.isFinite(audio.duration) || seconds >= audio.duration) throw new Error("range");
      audio.currentTime = seconds;
      await audio.play();
      setPlaybackError("");
    } catch {
      setPlaybackError(tr("راجع إن التسجيل جاهز وطوله يشمل التوقيت ده.", "Check that the recording has loaded and includes this timestamp."));
    }
  }
  function reference(label: string) {
    const seconds = lectureSeconds(label);
    return audioUrl && seconds !== null
      ? <button type="button" className="emph-time" dir="ltr" onClick={() => void playAt(seconds)}>{label} ▶</button>
      : <span className="emph-time" dir="ltr">{label}</span>;
  }
  const tabs: { id: StudioTab; label: string; show: boolean }[] = [
    { id: "notes", label: tr("📝 الملخص", "📝 Notes"), show: true },
    { id: "map", label: tr("🧠 خريطة ذهنية", "🧠 Mind map"), show: !!n.mind_map?.branches.length },
    { id: "podcast", label: tr("🎧 بودكاست", "🎧 Podcast"), show: !!n.podcast?.length },
    { id: "quiz", label: tr("🎯 اختبرني", "🎯 Quiz"), show: !!n.quiz?.length },
    { id: "cards", label: tr("🃏 بطاقات", "🃏 Cards"), show: !!n.flashcards?.length },
    { id: "questions", label: tr("❓ أسئلة متوقعة", "❓ Likely Qs"), show: n.likely_questions.length > 0 },
    { id: "transcript", label: tr("📜 النص", "📜 Transcript"), show: !!r.transcript?.segments.length },
  ];
  return (
    <article className="card stack lecture-view">
      <div className="row between wrap">
        <h3 style={{ fontSize: 18 }}>{n.title}</h3>
        {r.transcript ? <span className="pill" dir="ltr">⏱ {clock(r.transcript.duration)}</span> : r.source === "audio" ? <span className="pill">🎙️ {tr("تسجيل", "Recording")}</span> : <span className="pill">📄 PDF</span>}
      </div>
      {(r.transcript || r.source === "audio") && <details className="stack">
        <summary>{tr("ارجع للتسجيل الأصلي", "Listen to the original recording")}</summary>
        <label className="field">{tr("اختار نفس التسجيل من جهازك عشان تسمع موضع الشرح.", "Choose the original recording from your device to listen at a reference.")}
          <input type="file" accept="audio/*" onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) { setAudioUrl(URL.createObjectURL(file)); setPlaybackError(""); }
          }} />
        </label>
        {audioUrl && <audio controls ref={player} src={audioUrl} preload="metadata" />}
        {playbackError && <p role="alert">{playbackError}</p>}
      </details>}
      <div className="studio-tabs" role="tablist">
        {tabs.filter((x) => x.show).map((x) => (
          <button key={x.id} role="tab" aria-selected={tab === x.id} onClick={() => setTab(x.id)}>{x.label}</button>
        ))}
      </div>

      {tab === "notes" && (
        <div className="stack">
          <label className="field">{tr("طول المراجعة", "Reading depth")}
            <select className="input" value={depth} onChange={(event) => setDepth(event.target.value as typeof depth)}>
              {!!n.tldr?.length && <option value="brief">{tr("النقط الأساسية", "At a glance")}</option>}
              <option value="summary">{tr("ملخص سريع", "Short summary")}</option>
              <option value="full">{tr("الملاحظات بالمراجع", "Full notes and references")}</option>
            </select>
          </label>
          {depth === "brief" && n.tldr?.length ? <ol>{n.tldr.map((line, index) => <li key={index}>{line}</li>)}</ol> : <p className="small">{n.summary}</p>}
          {depth === "full" && <>
          {n.emphasis.length > 0 && (
            <section className="stack" style={{ gap: 6 }}>
              <b>🔥 {tr("الدكتور قال عليها مهمة", "What the lecturer stressed")}</b>
              {n.emphasis.map((e, i) => (
                <div key={i} className="emph-row">
                  {reference(e.time)}
                  <div>
                    <b className="small">{e.point}</b>
                    <div className="tiny muted">«{e.quote}»</div>
                  </div>
                </div>
              ))}
            </section>
          )}
          {(n.sections ?? []).map((sec, i) => (
            <section key={i} className="studio-sec">
              <div className="row between" style={{ gap: 8 }}><b>{sec.heading}</b>{sec.ref && reference(sec.ref)}</div>
              <ul className="small">{sec.points.map((p, k) => <li key={k} dir="auto">{p}</li>)}</ul>
              {sec.simple && <div className="simple small">💡 {sec.simple}</div>}
            </section>
          ))}
          {!n.sections?.length && n.key_points.length > 0 && <ul className="small">{n.key_points.map((k, i) => <li key={i}>{k}</li>)}</ul>}
          {(n.formulas?.length ?? 0) > 0 && (
            <section>
              <b>🧮 {tr("القوانين", "Formulas")}</b>
              {n.formulas!.map((f, i) => <div key={i} className="formula small"><b>{f.name}</b><code dir="ltr">{f.formula}</code><span className="muted">{f.when}</span></div>)}
            </section>
          )}
          {n.terms.length > 0 && (
            <section>
              <b>{tr("المصطلحات", "Terms")}</b>
              <ul className="small">{n.terms.map((t, i) => <li key={i}><b dir="auto">{t.term}</b>: {t.meaning}</li>)}</ul>
            </section>
          )}
          {(n.common_mistakes?.length ?? 0) > 0 && (
            <section className="mistakes small">
              <b>⚠️ {tr("أخطاء الطلبة بيقعوا فيها", "Common mistakes")}</b>
              <ul>{n.common_mistakes!.map((m, i) => <li key={i}>{m}</li>)}</ul>
            </section>
          )}
          {(n.examples.length > 0 || n.assignments.length > 0 || (n.connections?.length ?? 0) > 0) && (
            <section className="small stack" style={{ gap: 4 }}>
              {n.examples.length > 0 && <div><b>{tr("أمثلة:", "Examples:")}</b> {n.examples.join(" · ")}</div>}
              {n.assignments.length > 0 && <div><b>📌 {tr("مطلوب:", "To do:")}</b> {n.assignments.join(" · ")}</div>}
              {(n.connections?.length ?? 0) > 0 && <div><b>🔗 {tr("مرتبطة بـ:", "Connects to:")}</b> {n.connections!.join(" · ")}</div>}
            </section>
          )}
          </>}
        </div>
      )}
      {tab === "map" && n.mind_map && <MindMapView map={n.mind_map} />}
      {tab === "podcast" && n.podcast && <PodcastPlayer lines={n.podcast} title={n.title} />}
      {tab === "quiz" && n.quiz && <QuizBlock quiz={n.quiz} />}
      {tab === "cards" && n.flashcards && <CardDeck cards={n.flashcards} />}
      {tab === "questions" && (
        <div className="stack">
          {n.likely_questions.map((q, i) => (
            <details key={i} className="card q">
              <summary><b dir="auto">{q.question}</b><div className="tiny muted">{q.why}</div></summary>
              {q.model_answer && <div className="answer small" dir="auto">{q.model_answer}</div>}
            </details>
          ))}
        </div>
      )}
      {tab === "transcript" && r.transcript && (
        <div className="transcript small">
          {r.transcript.segments.map((s, i) => (
            <p key={i}>{audioUrl ? <button className="emph-time" dir="ltr" onClick={() => void playAt(s.start)}>{clock(s.start)} ▶</button> : <span className="emph-time" dir="ltr">{clock(s.start)}</span>} {s.text}</p>
          ))}
        </div>
      )}
      {onUse && <button className="btn primary" onClick={onUse}>🔮 {tr("ضيفها لتوقعات الامتحان", "Use it for exam predictions")}</button>}
    </article>
  );
}
