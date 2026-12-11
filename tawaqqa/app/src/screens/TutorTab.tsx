import { VoiceQuestion } from "../ui/VoiceQuestion";
import { Typed } from "../ui/Typed";
import { useEffect, useRef, useState } from "react";
import { aiBusyText, askTutor, clearConversation, conversation, getQuota, modeOf, report, ApiError, type ChatTurn, type TutorStyle } from "../lib/api";
import type { SavedAnalysis } from "../lib/types";
import { Mascot } from "../ui/art";
import { Paywall } from "../ui/Paywall";
import { resetIn } from "../lib/paywall";
import { trackProblem } from "../lib/track";
import { useT } from "../ui/context";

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
      return v === "explain" || v === "feynman" ? v : null;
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
    { id: "explain", icon: "💡", t: tr("اشرحلي", "Explain"), d: tr("شرح مباشر بأمثلة من ملزمتك.", "Direct explanations with examples from your material.") },
    { id: "socratic", icon: "🧭", t: tr("وصّلني للإجابة", "Lead me there"), d: tr("مش هيقولك الإجابة — هيسألك أسئلة صغيرة لحد ما توصلها بنفسك. (طريقة سقراط — اللي بتثبّت المعلومة أكتر بكتير من الحفظ)", "No answers — small questions until you get there yourself (Socratic method).") },
    { id: "feynman", icon: "🎓", t: tr("اشرحها إنت", "You teach it"), d: tr("إنت تشرح الدرس بكلامك، وهو يصححلك ويديك درجة من 10 ويوريك الثغرات. (تقنية فاينمان — لو عرفت تشرحها يبقى فهمتها)", "You explain, it corrects you, scores you /10 and shows the gaps (Feynman technique).") },
    { id: "drill", icon: "⚡", t: tr("مراجعة سريعة متلخبطة", "Mixed rapid review"), d: tr("أسئلة سريعة من مواضيع مختلفة ورا بعض بالعدّاد. (الاسترجاع المتداخل — أقوى طريقة مذاكرة في الأبحاث)", "Quick questions mixing topics, with a running score (interleaved retrieval).") },
  ];
  const cur = STYLES.find((x) => x.id === style)!;
  const chips =
    style === "socratic" ? [tr(`وصّلني أفهم «${top}»`, `Lead me to understand "${top}"`), tr("وصّلني لحل مسألة صعبة من المادة", "Lead me through a hard problem")]
    : style === "feynman" ? [tr(`عايز أشرحلك «${top}»`, `I'll explain "${top}"`), tr("اختارلي إنت موضوع أشرحه", "Pick a topic for me to explain")]
    : style === "drill" ? [tr("ابدأ المراجعة السريعة", "Start the rapid review"), tr("ركّز على المواضيع الأهم بس", "Only the most likely topics")]
    : [
        tr(`اشرحلي «${top}» من الأول`, `Explain "${top}" from scratch`),
        tr("اشرحها أبسط", "Explain it simpler"),
        tr("هات مثال محلول", "Give me a worked example"),
        tr("اختبرني بسؤال زي الامتحان", "Quiz me like the exam"),
        tr("لخّصلي المادة في 5 نقط", "Summarise the subject in 5 points"),
      ];

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy || walled) return;
    setErr(null);
    setBusy(true);
    setTurns((t) => [...t, { role: "user", content: question }]);
    setQ("");
    try {
      const r = await askTutor(item.result, turns, question, modeOf(item.result, lang), style);
      setFresh(turns.length + 1);
      setTurns((t) => [...t, { role: "assistant", content: r.answer }]);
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
    void send(autoStart === "feynman"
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

      <div className="tutor-modes" role="radiogroup" aria-label={tr("طريقة المذاكرة", "Study mode")}>
        {STYLES.map((x) => (
          <button key={x.id} role="radio" aria-checked={style === x.id} onClick={() => { if (x.id !== style) { setStyle(x.id); if (turns.length) setTurns([]); } }}>
            <span aria-hidden>{x.icon}</span> {x.t}
          </button>
        ))}
      </div>
      <p className="muted small" style={{ margin: 0 }}>{cur.d}</p>

      <div className="chat" aria-live="polite">
        {turns.length === 0 && <p className="muted small" style={{ textAlign: "center" }}>{tr("ابدأ بسؤال، أو اختار من الاقتراحات تحت 👇", "Ask anything, or pick a suggestion below 👇")}</p>}
        {turns.map((m, i) => (
          <div key={i} className={`bubble ${m.role}`}>
            {fromWa.has(i) && <span className="ch">{fromWa.get(i) === "telegram" ? `✈️ ${tr("من تيليجرام", "via Telegram")}` : `💬 ${tr("من واتساب", "via WhatsApp")}`}</span>}
            <div className="bubble-text">{m.role === "assistant" ? <Typed text={m.content} live={i === fresh} /> : m.content}</div>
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
        <textarea className="input" rows={2} readOnly={walled} maxLength={2000} value={q} onChange={(e) => setQ(e.target.value)} placeholder={style === "feynman" ? tr("اشرح بكلامك كأنك بتشرح لأخوك الصغير…", "Explain in your own words…") : style === "drill" || style === "socratic" ? tr("اكتب إجابتك…", "Type your answer…") : tr("اكتب سؤالك بالعامية عادي…", "Type your question…")} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(q); } }} />
        <button className="btn primary" disabled={!q.trim() || busy || walled}>{walled ? `🔒 ${tr("اسأل", "Ask")}` : tr("اسأل", "Ask")}</button>
      </form>
      {turns.length > 0 && <button className="link-btn muted-link tiny" style={{ justifySelf: "start" }} onClick={async () => { if (!window.confirm(tr("تمسح المحادثة دي من الموقع وواتساب؟", "Delete this conversation everywhere?"))) return; await clearConversation(item.result.id); setTurns([]); setFromWa(new Map()); }}>🗑️ {tr("امسح المحادثة", "Delete conversation")}</button>}
      {left !== null && left !== 1 && !walled && <span className="muted tiny">{tr(`فاضل ${left} سؤال`, `${left} questions left`)}</span>}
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
