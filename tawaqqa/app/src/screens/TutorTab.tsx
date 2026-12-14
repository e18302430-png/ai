import { arCount } from "../lib/arCount";
import { VisualText } from "../ui/VisualText";
import { BOARD_MODE, Chalkboard, isBoard } from "../ui/Chalkboard";
import { BrainNote, BrainPanel } from "../ui/BrainPanel";
import { BrainQuiz } from "../ui/BrainQuiz";
import { VoiceQuestion } from "../ui/VoiceQuestion";
import { Typed } from "../ui/Typed";
import { useEffect, useRef, useState } from "react";
import { aiBusyText, askTutor, brainLesson, teacherVoice, clearConversation, conversation, getQuota, modeOf, report, ApiError, type ChatTurn, type TutorStyle } from "../lib/api";
import type { SavedAnalysis } from "../lib/types";
import { Mascot } from "../ui/art";
import { Paywall } from "../ui/Paywall";
import { resetIn } from "../lib/paywall";
import { trackProblem, trackStep } from "../lib/track";
import { useT } from "../ui/context";
import { naturalVoiceReady, playTeacher, speakAll } from "../lib/speak";

/** 0.1 s of silence: unlocks audio playback inside a tap (iOS). */
const SILENT = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";

/** «اسأل توقّع» — a private tutor that answers from the student's own material. */
export function TutorTab({ item, onUpgrade }: { item: SavedAnalysis; onUpgrade?: () => void }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const key = `tutor:${item.result.id}`;
  const [turns, setTurns] = useState<ChatTurn[]>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(key) || "[]");
    } catch {
      return [];
    }
  });
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [fresh, setFresh] = useState(-1); // index of the answer that just arrived → typed out live
  const [err, setErr] = useState<string | null>(null);
  /** Seconds since the question was sent: a silent spinner for a minute feels broken. */
  const [waited, setWaited] = useState(0);
  useEffect(() => {
    if (!busy) { setWaited(0); return; }
    const started = Date.now();
    const t = setInterval(() => setWaited(Math.round((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(t);
  }, [busy]);
  const [left, setLeft] = useState<number | null>(null);
  /** Out of free questions: the composer locks (no pressing «اسأل» into a wall again and again). */
  const walled = err === "__paywall";
  // Already out when the tab opens → show the wall right away instead of letting them type a question first.
  useEffect(() => {
    let live = true;
    getQuota().then((s) => {
      if (!live || !s || s.paid || !s.tutor) return;
      setLeft(s.tutor.remaining);
      if (s.tutor.remaining <= 0) { setErr((e) => e ?? "__paywall"); trackProblem("quota_exceeded", "/api/tutor"); } // the same lead signal as a refused question (once a session)
    }).catch(() => {});
    return () => { live = false; };
  }, []);
  // «ابدأ بموادك» → «اشرحلي الدروس» / «أشرح أنا وتصححلي»: open already teaching the first lesson.
  const [autoStart] = useState<TutorStyle | null>(() => {
    try {
      const v = sessionStorage.getItem("tawaqqa.tutorStart");
      sessionStorage.removeItem("tawaqqa.tutorStart");
      return v === "explain" || v === "feynman" || v === "podcast" ? v : null;
    } catch {
      return null;
    }
  });
  // «💎 أغلى الدروس» / «⚡ الخطوة الجاية» → the tutor opens teaching exactly that lesson.
  const [startTopic] = useState<string | null>(() => {
    try {
      const v = sessionStorage.getItem("tawaqqa.tutorTopic");
      sessionStorage.removeItem("tawaqqa.tutorTopic");
      return v;
    } catch {
      return null;
    }
  });
  const [style, setStyle] = useState<TutorStyle>(autoStart ?? "explain");
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  /* 🎙️ the podcast teacher's voice */
  const [speaking, setSpeaking] = useState(false);
  const [rate, setRate] = useState(1);
  const stopVoice = useRef<() => void>(() => {});
  const canSpeak = typeof window !== "undefined" && ("speechSynthesis" in window || "Audio" in window);
  const player = useRef<HTMLAudioElement>(null);
  const [preparing, setPreparing] = useState(false);
  /** 🎙️ صوت طبيعي (server, human-like) by default; 📱 صوت الموبايل if they prefer it or it's unavailable. */
  const [natural, setNatural] = useState(() => { try { return localStorage.getItem("tawaqqa.teacherVoice") !== "device"; } catch { return true; } });
  function say(text: string) {
    stopVoice.current();
    setSpeaking(true);
    const onEnd = () => { setSpeaking(false); setPreparing(false); };
    stopVoice.current = natural && naturalVoiceReady() && player.current
      ? playTeacher(text, { rate, audio: player.current, fetchPart: (t) => teacherVoice(t, 1), onEnd, onLoading: setPreparing })
      : speakAll(text, { rate, onEnd });
  }
  function hush() {
    stopVoice.current();
    stopVoice.current = () => {};
    setSpeaking(false);
    setPreparing(false);
  }
  /** iOS only lets a page talk after a tap: a silent word inside the tap unlocks the voice for the answer that arrives later. */
  function unlockVoice() {
    if (!canSpeak || speaking) return;
    try { window.speechSynthesis?.speak(Object.assign(new SpeechSynthesisUtterance(" "), { volume: 0 })); } catch { /* no voice */ }
    // The same <audio> later plays the natural voice: one muted play inside the tap unlocks it on iPhone.
    const a = player.current;
    if (a) { a.muted = true; a.src = SILENT; a.play().then(() => a.pause(), () => {}); }
  }
  useEffect(() => () => stopVoice.current(), []);
  useEffect(() => { trackStep("tutor", "open"); }, []);
  useEffect(() => { if (style !== "podcast") hush(); }, [style]); // eslint-disable-line react-hooks/exhaustive-deps
  const lastAnswer = [...turns].reverse().find((t) => t.role === "assistant")?.content ?? "";
  const [fromWa, setFromWa] = useState<Map<number, string>>(new Map());

  // Cloud: the server owns the conversation (shared with WhatsApp) — load it once.
  useEffect(() => {
    conversation(item.result.id).then((msgs) => {
      if (!msgs || !msgs.length) return;
      setTurns(msgs.map((m) => ({ role: m.role, content: m.content })));
      setFromWa(new Map(msgs.map((m, i) => [i, m.channel] as const).filter(([, c]) => c === "whatsapp" || c === "telegram")));
    });
  }, [item.result.id]);

  useEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(turns.slice(-30)));
    } catch {
      /* private mode */
    }
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [turns, key]);

  const top = item.result.topics[0]?.name ?? "";
  const STYLES: { id: TutorStyle; icon: string; t: string; d: string }[] = [
    { id: "podcast", icon: "🎙️", t: tr("مدرّس بودكاست", "Teacher podcast"), d: tr("المدرّس بيشرحلك المادة بصوته بالترتيب زي ملفك، حتة حتة. وقّفه في أي لحظة بـ «✋ اسأل» واسأله بصوتك أو بالكتابة، وبعدها قول «كمّل» يرجع مكان ما وقف.", "The teacher explains your material aloud, in file order. Stop any time with ✋ to ask, then say «continue».") },
    { id: "explain", icon: "💡", t: tr("اشرحلي", "Explain"), d: tr("شرح مباشر بأمثلة من ملزمتك.", "Direct explanations with examples from your material.") },
    ...(BOARD_MODE ? [{ id: "board" as TutorStyle, icon: "📋", t: tr("السبورة", "Whiteboard"), d: tr("المدرّس يكتبلك الشرح على السبورة سطر سطر، والمعادلات المعقدة مكتوبة صح (كسور، جذور، أسس، تكامل…) والمسألة محلولة خطوة خطوة لحد الإجابة.", "The tutor writes it on a chalkboard line by line — real equations (fractions, roots, powers, integrals…) and problems solved step by step.") }] : []),
    { id: "socratic", icon: "🧭", t: tr("وصّلني للإجابة", "Lead me there"), d: tr("مش هيقولك الإجابة — هيسألك أسئلة صغيرة لحد ما توصلها بنفسك. (طريقة سقراط — اللي بتثبّت المعلومة أكتر بكتير من الحفظ)", "No answers — small questions until you get there yourself (Socratic method).") },
    { id: "feynman", icon: "🎓", t: tr("اشرحها إنت", "You teach it"), d: tr("إنت تشرح الدرس بكلامك، وهو يصححلك ويديك درجة من 10 ويوريك الثغرات. (تقنية فاينمان — لو عرفت تشرحها يبقى فهمتها)", "You explain, it corrects you, scores you /10 and shows the gaps (Feynman technique).") },
    { id: "drill", icon: "⚡", t: tr("مراجعة سريعة متلخبطة", "Mixed rapid review"), d: tr("أسئلة سريعة من مواضيع مختلفة ورا بعض بالعدّاد. (الاسترجاع المتداخل — أقوى طريقة مذاكرة في الأبحاث)", "Quick questions mixing topics, with a running score (interleaved retrieval).") },
  ];
  const cur = STYLES.find((x) => x.id === style)!;
  const chips =
    style === "podcast" ? (turns.length ? [tr("كمّل", "Continue"), tr("اشرحها تاني أبسط", "Again, simpler"), tr("هات مثال", "An example")] : [tr("ابدأ الحلقة من أول محاضرة", "Start from lecture 1"), tr(`ابدأ من «${top}»`, `Start from "${top}"`)])
    : style === "socratic" ? [tr(`وصّلني أفهم «${top}»`, `Lead me to understand "${top}"`), tr("وصّلني لحل مسألة صعبة من المادة", "Lead me through a hard problem")]
    : style === "feynman" ? [tr(`عايز أشرحلك «${top}»`, `I'll explain "${top}"`), tr("اختارلي إنت موضوع أشرحه", "Pick a topic for me to explain")]
    : style === "board" ? [tr(`اشرحلي «${top}» على السبورة`, `Explain "${top}" on the board`), tr("حل مسألة صعبة من المادة خطوة خطوة", "Solve a hard problem step by step"), tr("اكتبلي قوانين الدرس كلها", "Write all the lesson's formulas")]
    : style === "drill" ? [tr("ابدأ المراجعة السريعة", "Start the rapid review"), tr("ركّز على المواضيع الأهم بس", "Only the most likely topics")]
    : [
        tr(`اشرحلي «${top}» من الأول`, `Explain "${top}" from scratch`),
        tr("اشرحها أبسط", "Explain it simpler"),
        tr("هات مثال محلول", "Give me a worked example"),
        tr("اختبرني بسؤال زي الامتحان", "Quiz me like the exam"),
        tr("لخّصلي المادة في 5 نقط", "Summarise the subject in 5 points"),
      ];

  /** «🧠 المخ بيذاكر»: a studied topic's lesson from the brain, on the smart board + its quiz (zero AI). */
  async function openLesson(t: { id: string; name: string }) {
    if (busy) return;
    setErr(null);
    setBusy(true);
    const r = await brainLesson(item.result.id, t.id, modeOf(item.result, lang)).catch(() => null).finally(() => setBusy(false));
    if (!r) { setErr(tr(`الدرس ده مش جاهز دلوقتي. جرّب تاني بعد شوية، أو اسأل عنه عادي.`, `That lesson isn't ready right now. Try again shortly, or just ask about it.`)); return; }
    setFresh(turns.length + 1);
    setTurns((x) => [...x, { role: "user", content: tr(`📋 درس «${r.topic}» من المخ`, `📋 "${r.topic}" lesson from the brain`) }, { role: "assistant", content: r.board, brain: "memory", quiz: r.questions }]);
  }

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy || walled) return;
    trackStep("tutor", "start");
    if (style === "podcast") { hush(); unlockVoice(); }
    setErr(null);
    setBusy(true);
    setTurns((t) => [...t, { role: "user", content: question }]);
    setQ("");
    try {
      const r = await askTutor(item.result, turns, question, modeOf(item.result, lang), style);
      setFresh(turns.length + 1);
      trackStep("tutor", "done"); // got a real answer
      setTurns((t) => [...t, { role: "assistant", content: r.answer, brain: r.brain, sources: r.sources, quiz: r.quiz }]);
      if (style === "podcast" && canSpeak) say(r.answer);
      const tutorLeft = r.quota?.tutor?.remaining;
      if (typeof tutorLeft === "number") setLeft(tutorLeft);
      if (tutorLeft === 0 && !r.quota?.paid) setErr("__paywall"); // that was the last free one: lock now, not on the next press
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      setTurns((t) => t.slice(0, -1));
      setQ(question);
      setErr(
        code === "quota_exceeded" ? "__paywall"
        : code === "exam_blackout" ? tr("المدرّس واقف مؤقتًا وقت الامتحانات الرسمية. بالتوفيق يا بطل 💜", "The tutor is paused during official exam hours. Good luck!")
        : aiBusyText(code, lang === "ar") ?? tr("حصلت مشكلة، جرّب تاني.", "Something went wrong, try again."),
      );
    } finally {
      setBusy(false);
    }
  }

  const started = useRef(false);
  useEffect(() => {
    if (!autoStart || started.current || (turns.length && !startTopic)) return;
    started.current = true;
    const lesson = startTopic || (item.result.topics[0]?.name ?? "");
    void send(autoStart === "podcast"
      ? tr(`ابدأ الحلقة: اشرحلي «${lesson}» بصوتك كإنك مدرّس في بودكاست، بالترتيب زي الملف.`, `Start the episode: teach "${lesson}" like a podcast teacher, in file order.`)
      : autoStart === "feynman"
      ? tr(`عايز أشرحلك «${lesson}» بكلامي. ابدأ اسألني وقولّي أبدأ منين، وبعدين صحّحلي واديني درجة من 10.`, `I want to explain "${lesson}" in my own words. Tell me where to start, then correct me and score me /10.`)
      : tr(`اشرحلي «${lesson}» من الأول خطوة بخطوة بأمثلة من موادي، وفي الآخر اسألني سؤال أتأكد بيه إني فهمت.`, `Explain "${lesson}" from scratch, step by step with examples from my material, then ask me one question to check I understood.`));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="stack tutor">
      <div className="card tip" style={{ cursor: "default" }}>
        <Mascot />
        <span className="stack" style={{ gap: 4 }}>
          <b>{tr("اسأل توقّع — مدرّسك الخاص الساعة 2 بالليل", "Ask Tawaqqa — your 2 a.m. tutor")}</b>
          <span className="muted small">{tr("بيرد من ملخص مادتك أنت وبأسلوب الممتحن. لو حاجة مش في ملزمتك هيقولك.", "Answers from your own material in your examiner's style — and tells you when something isn't in it.")}</span>
        </span>
      </div>

      <BrainPanel analysisId={item.result.id} subject={item.result.meta?.subject || item.result.course_title || ""} topics={item.result.topics.length} lang={lang} mode={modeOf(item.result, lang)} onLesson={openLesson} />

      <div className="tutor-modes" role="radiogroup" aria-label={tr("طريقة المذاكرة", "Study mode")}>
        {STYLES.map((x) => (
          <button key={x.id} role="radio" aria-checked={style === x.id} onClick={() => { if (x.id !== style) { setStyle(x.id); if (turns.length) setTurns([]); } }}>
            <span aria-hidden>{x.icon}</span> {x.t}
          </button>
        ))}
      </div>
      <p className="muted small" style={{ margin: 0 }}>{cur.d}</p>
      <audio ref={player} hidden preload="auto" />
      {style === "podcast" && (
        <div className={`card pod-teacher ${speaking ? "on" : ""}`} role="group" aria-label={tr("مدرّس بودكاست", "Teacher podcast")}>
          <div className="pod-teacher-head">
            <span className="pod-teacher-mic" aria-hidden>🎙️</span>
            <b>{preparing ? tr("المدرّس بيحضّر صوته…", "Preparing the voice…") : speaking ? tr("المدرّس بيشرح دلوقتي…", "The teacher is talking…") : busy ? tr("المدرّس بيحضّر الجزء الجاي…", "Preparing the next part…") : turns.length ? tr("واقف — تسأل ولا نكمّل؟", "Paused — ask or continue?") : tr("جاهز يبدأ الحلقة", "Ready to start")}</b>
          </div>
          {canSpeak ? (
            <div className="row wrap" style={{ gap: 8 }}>
              {speaking ? (
                <>
                  <button className="btn primary pod-ask" onClick={() => { hush(); box.current?.focus(); }}>✋ {tr("وقّف واسأل", "Stop & ask")}</button>
                  <button className="btn" onClick={hush}>⏸ {tr("وقّف", "Pause")}</button>
                </>
              ) : (
                <>
                  <button className="btn primary" disabled={busy || walled} onClick={() => send(turns.length ? tr("كمّل", "Continue") : tr("ابدأ الحلقة من أول محاضرة بالترتيب.", "Start the episode from lecture 1, in order."))}>
                    {turns.length ? `⏭ ${tr("كمّل الحلقة", "Continue")}` : `▶ ${tr("ابدأ الحلقة", "Start the episode")}`}
                  </button>
                  {lastAnswer && <button className="btn" disabled={busy} onClick={() => { unlockVoice(); say(lastAnswer); }}>🔁 {tr("اسمع آخر جزء تاني", "Replay last part")}</button>}
                </>
              )}
              <div className="seg" role="group" aria-label={tr("الصوت", "Voice")}>
                {([[true, tr("🎙️ صوت طبيعي", "🎙️ Natural")], [false, tr("📱 صوت الموبايل", "📱 Device")]] as const).map(([v, label]) => (
                  <button key={String(v)} aria-pressed={natural === v} onClick={() => { setNatural(v); try { localStorage.setItem("tawaqqa.teacherVoice", v ? "natural" : "device"); } catch { /* */ } }}>{label}</button>
                ))}
              </div>
              <div className="seg" role="group" aria-label={tr("السرعة", "Speed")}>
                {[0.9, 1, 1.2].map((x) => <button key={x} aria-pressed={rate === x} onClick={() => setRate(x)} dir="ltr">{x}×</button>)}
              </div>
            </div>
          ) : (
            <span className="tiny muted">{tr("المتصفح ده مبيقراش بصوت — الشرح هيظهر مكتوب تحت، وجرّب Chrome علشان تسمعه.", "This browser can't read aloud — the explanation shows as text; try Chrome to hear it.")}</span>
          )}
          <span className="tiny muted">{tr("💡 اسأل بصوتك بزرار المايك تحت، أو اكتب. بعد ما يرد قول «كمّل» يرجع مكان ما وقف.", "💡 Ask with the mic below or type. Then say «continue» to pick up where it stopped.")}</span>
        </div>
      )}

      <div className="chat" aria-live="polite">
        {turns.length === 0 && <p className="muted small" style={{ textAlign: "center" }}>{tr("ابدأ بسؤال، أو اختار من الاقتراحات تحت 👇", "Ask anything, or pick a suggestion below 👇")}</p>}
        {turns.map((m, i) => (
          <div key={i} className={`bubble ${m.role}`}>
            {fromWa.has(i) && <span className="ch">{fromWa.get(i) === "telegram" ? `✈️ ${tr("من تيليجرام", "via Telegram")}` : `💬 ${tr("من واتساب", "via WhatsApp")}`}</span>}
            <div className="bubble-text">{m.role === "assistant" ? isBoard(m.content) ? <Chalkboard text={m.content} live={i === fresh} lang={lang} onAsk={(t, go) => (go ? void send(t) : (setQ(t), box.current?.focus()))} /> : <Typed text={m.content} live={i === fresh} render={(t) => <VisualText text={t} still={i !== fresh} />} /> : m.content}</div>
            {m.role === "assistant" && m.quiz?.length ? <BrainQuiz questions={m.quiz} lang={lang} /> : null}
            {m.role === "assistant" && <BrainNote brain={m.brain} sources={m.sources} lang={lang} />}
            {m.role === "assistant" && <WrongButton analysisId={item.result.id} content={`Q: ${turns[i - 1]?.content ?? ""}\nA: ${m.content}`} />}
          </div>
        ))}
        {busy && <div className="bubble assistant typing"><span /><span /><span />{waited >= 8 && <small className="typing-note">{waited < 25 ? tr(`بيكتب إجابة كاملة… ${waited} ث`, `Writing a full answer… ${waited}s`) : tr(`الضغط عالي شوية، ثواني ونخلص… ${waited} ث`, `Busy right now, almost there… ${waited}s`)}</small>}</div>}
        <div ref={end} />
      </div>

      <div className="chips">
        {chips.map((c) => (
          <button key={c} className="pill" style={{ border: 0, cursor: "pointer" }} disabled={busy || walled} onClick={() => send(c)}>{c}</button>
        ))}
      </div>
      {err === "__paywall" ? (
        <Paywall
          headline={q.trim() ? tr("سؤالك محفوظ، كمّل من مكان ما وقفت", "Your question is saved — continue where you left off") : tr("كنت شغال حلو — ماتوقفش في النص", "You were on a roll — don't stop halfway")}
          value={tr(`خلصت أسئلتك المجانية النهارده. بترجعلك ببلاش ${resetIn("ar")} (12 بالليل) — أو كمّل دلوقتي: المشتركين بياخدوا 15 سؤال في اليوم من ملزمتهم.`, `You've used today's free questions. They come back ${resetIn("en")} (midnight Cairo) — or keep going now: subscribers get 15 a day.`)}
          cta={tr("كمّل المذاكرة", "Keep studying")}
          onUpgrade={onUpgrade}
          subject={item.result.meta.subject}
        />
      ) : err ? (
        <div className="error tutor-err">
          <span>{err}</span>
          {q.trim() && <button type="button" className="btn small" onClick={() => send(q)}>🔁 {tr("جرّب تاني", "Try again")}</button>}
        </div>
      ) : null}
      {left === 1 && !walled && <div className="banner small">{tr("فاضل سؤال واحد ببلاش النهارده.", "One free question left today.")}</div>}
      <VoiceQuestion disabled={!!busy || walled} onTranscript={(text) => setQ((previous) => [previous.trim(), text].filter(Boolean).join(" ").slice(0, 2000))} />
      <form className="composer" onSubmit={(e) => { e.preventDefault(); send(q); }}>
        <textarea ref={box} className="input" rows={2} readOnly={walled} maxLength={2000} value={q} onChange={(e) => setQ(e.target.value)} placeholder={style === "podcast" ? tr("✋ اسأل المدرّس عن أي حاجة قالها… أو اكتب «كمّل»", "✋ Ask about anything it said… or type «continue»") : style === "feynman" ? tr("اشرح بكلامك كأنك بتشرح لأخوك الصغير…", "Explain in your own words…") : style === "drill" || style === "socratic" ? tr("اكتب إجابتك…", "Type your answer…") : tr("اكتب سؤالك بالعامية عادي…", "Type your question…")} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(q); } }} />
        <button className="btn primary" disabled={!q.trim() || busy || walled}>{walled ? `🔒 ${tr("اسأل", "Ask")}` : tr("اسأل", "Ask")}</button>
      </form>
      {turns.length > 0 && <button className="link-btn muted-link tiny" style={{ justifySelf: "start" }} onClick={async () => { if (!window.confirm(tr("تمسح المحادثة دي من الموقع وواتساب؟", "Delete this conversation everywhere?"))) return; await clearConversation(item.result.id); setTurns([]); setFromWa(new Map()); }}>🗑️ {tr("امسح المحادثة", "Delete conversation")}</button>}
      {left !== null && left !== 1 && !walled && <span className="muted tiny">{tr(`فاضل ${arCount(left, "question")}`, `${left} questions left`)}</span>}
    </div>
  );
}

function WrongButton({ analysisId, content }: { analysisId: string; content: string }) {
  const { lang } = useT();
  const [sent, setSent] = useState(false);
  return (
    <button
      className="link-btn muted-link tiny"
      disabled={sent}
      onClick={async () => {
        const reason = window.prompt(lang === "ar" ? "إيه الغلط في الإجابة؟" : "What's wrong with this answer?");
        if (reason === null) return;
        setSent(await report(analysisId, "tutor_answer", reason, content));
      }}
    >
      {sent ? (lang === "ar" ? "وصلنا ✓" : "Reported ✓") : lang === "ar" ? "⚠️ الإجابة دي غلط" : "⚠️ This answer is wrong"}
    </button>
  );
}
