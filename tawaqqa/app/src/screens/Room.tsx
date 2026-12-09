import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "../ui/context";
import { decodePlace, placeLabel } from "../lib/studentProfile";
import {
  ApiError, roomAi, roomDelete, roomErrorText, roomFeed, roomPost, roomReply, roomReport, roomSolve, roomThread, roomVote,
  type RoomFeed, type RoomPost, type RoomScope, type RoomThread,
} from "../lib/api";
import "./room.css";

/**
 * «💬 أوضة الدفعة»: an anonymous room per batch + one for every student. Nobody's name, photo or number is
 * shown — each student is an animal nickname that only holds inside that room. Questions, answers, «👍 مفيد»,
 * «✅ ده الحل», and «🤖 خلّي توقّع يجاوب» when nobody has answered yet.
 */
export function Room({ track, subjects, openId, ask, onUpgrade }: { track: string | null; subjects: string[]; openId?: string; ask?: { subject: string; topic: string }; onUpgrade: () => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  const place = decodePlace(track);
  const [scope, setScope] = useState<RoomScope>(place ? "batch" : "all");
  const [sort, setSort] = useState<"new" | "open">("new");
  const [subject, setSubject] = useState<string>("");
  const [feed, setFeed] = useState<RoomFeed | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(openId ?? null);
  const [more, setMore] = useState(false);

  const load = useCallback(async (quiet = false) => {
    try {
      const f = await roomFeed(scope, { sort, subject: subject || undefined });
      setFeed(f);
      setMore(f.posts.length >= 30);
      if (!quiet) setErr(null);
    } catch (e) {
      if (!quiet) setErr(roomErrorText(e instanceof ApiError ? e.code : "generic", ar));
    }
  }, [scope, sort, subject, ar]);

  useEffect(() => { setFeed(null); void load(); }, [load]);
  // Live enough without a socket: refresh every 20 s while the page is visible.
  useEffect(() => {
    if (open) return;
    const id = setInterval(() => { if (document.visibilityState === "visible") void load(true); }, 20_000);
    return () => clearInterval(id);
  }, [load, open]);

  const loadMore = async () => {
    const last = feed?.posts.at(-1);
    if (!feed || !last) return;
    const f = await roomFeed(scope, { sort, subject: subject || undefined, before: last.last_at }).catch(() => null);
    if (f) { setFeed({ ...feed, posts: [...feed.posts, ...f.posts.filter((p) => !feed.posts.some((x) => x.id === p.id))] }); setMore(f.posts.length >= 30); }
  };

  if (open) return <Thread id={open} onBack={() => { setOpen(null); void load(true); }} onUpgrade={onUpgrade} />;

  const label = scope === "batch" ? placeLabel(place, lang) : tr("كل طلاب توقّع", "All Tawaqqa students");
  return (
    <main className="screen stack-lg rm">
      <header className="rm-head">
        <h2>💬 {tr("أوضة الدفعة", "Batch room")}</h2>
        <p className="rm-where">{label}</p>
        {feed?.me && (
          <p className="rm-me">
            {tr("إنت هنا باسم", "Here you are")} <b>{feed.me.emoji} {feed.me.name}</b> · {tr("محدش يعرف إنت مين، ولا إنت تعرف حد 🔒", "nobody knows who you are 🔒")}
          </p>
        )}
      </header>

      <div className="rm-tabs" role="tablist">
        <button role="tab" aria-selected={scope === "batch"} disabled={!place} onClick={() => { setScope("batch"); setSubject(""); }}>
          🎓 {tr("دفعتي", "My batch")}
        </button>
        <button role="tab" aria-selected={scope === "all"} onClick={() => { setScope("all"); setSubject(""); }}>
          🌍 {tr("كل الطلاب", "Everyone")}
        </button>
      </div>
      {!place && <p className="rm-note">{tr("كمّل كليتك وفرقتك (أو شعبتك) من «حسابي» عشان تدخل أوضة دفعتك.", "Add your faculty and year (or track) in Settings to join your batch room.")}</p>}

      {feed && feed.week.questions > 0 && (
        <p className="rm-pulse">⚡ {tr(`${feed.week.questions} سؤال من ${feed.week.people} طالب الأسبوع ده`, `${feed.week.questions} questions from ${feed.week.people} students this week`)}</p>
      )}

      {feed?.digest && (
        <section className="rm-digest" aria-label={tr("ملخص الأسبوع", "Weekly summary")}>
          <b>📊 {tr("ملخص دفعتك الأسبوع ده", "Your batch this week")}</b>
          <p dir="auto">{feed.digest.summary}</p>
          {feed.digest.topics.length > 0 && <div className="rm-digest-topics">{feed.digest.topics.map((x) => <span key={x}>{x}</span>)}</div>}
        </section>
      )}

      {feed?.heroes && feed.heroes.length > 0 && (
        <section className="rm-heroes" aria-label={tr("أبطال الدفعة", "Batch heroes")}>
          <b>🏅 {tr("أبطال الدفعة الأسبوع ده", "This week's heroes")}</b>
          <ol>
            {feed.heroes.map((h) => (
              <li key={h.rank} data-me={h.me}><span aria-hidden>{["🥇", "🥈", "🥉"][h.rank - 1]}</span>{h.emoji} {h.name}{h.me && <i>{tr("إنت", "you")}</i>}<small>{h.points} {tr("نقطة", "pts")}</small></li>
            ))}
          </ol>
          <small className="rm-heroes-how">{(feed.myPoints ?? 0) > 0 ? tr(`إنت معاك ${feed.myPoints} نقطة 💪 `, `You have ${feed.myPoints} pts 💪 `) : ""}{tr("كل رد = 2، كل 👍 = 1، و«ده الحل» = 5", "Each answer = 2, each 👍 = 1, «the answer» = 5")}</small>
        </section>
      )}

      <Composer key={scope + (ask?.topic ?? "")} scope={scope} subjects={subjects} ask={ask} onPosted={(id) => { setSort("new"); setSubject(""); void load(); setOpen(id); }} />

      {feed && feed.hot.length > 0 && (
        <div className="rm-hot" aria-label={tr("الأكتر سؤالًا", "Most asked")}>
          <span>🔥</span>
          {feed.hot.map((h) => (
            <button key={h.subject} aria-pressed={subject === h.subject} onClick={() => setSubject(subject === h.subject ? "" : h.subject)}>
              {h.subject} <small>{h.n}</small>
            </button>
          ))}
        </div>
      )}

      <div className="rm-sort">
        <button aria-pressed={sort === "new"} onClick={() => setSort("new")}>{tr("الأحدث", "Latest")}</button>
        <button aria-pressed={sort === "open"} onClick={() => setSort("open")}>🙋 {tr("مستنيين رد", "Unanswered")}</button>
      </div>

      {err && <p className="error" role="alert">{err}</p>}
      {!feed && !err && <div className="rm-skel" aria-busy="true"><span /><span /><span /></div>}
      {feed && feed.posts.length === 0 && (
        <div className="rm-empty">
          <b>{sort === "open" ? tr("كل الأسئلة اترد عليها 👏", "Every question has an answer 👏") : tr("لسه محدش سأل هنا — خليك أول واحد 🚀", "Nobody has asked yet — be the first 🚀")}</b>
          <small>{tr("اسأل في أي حاجة واقفة معاك، أو قول لدفعتك إيه اللي فهمته — من غير اسمك.", "Ask anything you're stuck on, or share what you understood — anonymously.")}</small>
        </div>
      )}
      <ul className="rm-list">
        {feed?.posts.map((p) => <PostCard key={p.id} p={p} onOpen={() => setOpen(p.id)} />)}
      </ul>
      {more && <button className="btn ghost block" onClick={loadMore}>{tr("أقدم", "Older")}</button>}

      <details className="rm-rules">
        <summary>🛡️ {tr("قواعد الأوضة", "Room rules")}</summary>
        <ul>
          <li>{tr("محدش بيشوف اسمك ولا صورتك ولا رقمك — إنت اسم حيوان بس جوه الأوضة دي.", "No names, photos or numbers — just a nickname in this room.")}</li>
          <li>{tr("ممنوع أرقام تليفونات أو لينكات أو حسابات — عشان محدش يتنصب عليه.", "No phone numbers, links or handles.")}</li>
          <li>{tr("مفيش امتحانات متسربة ولا بيع ملخصات — دي أوضة مذاكرة.", "No leaked exams or selling.")}</li>
          <li>{tr("أي رسالة 3 يبلّغوا عنها بتختفي لحد ما الإدارة تراجعها.", "Anything reported by 3 students is hidden until reviewed.")}</li>
        </ul>
      </details>
    </main>
  );
}

function ago(iso: string, ar: boolean) {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (m < 1) return ar ? "دلوقتي" : "now";
  if (m < 60) return ar ? `من ${m} د` : `${m}m`;
  const h = Math.round(m / 60);
  if (h < 24) return ar ? `من ${h} س` : `${h}h`;
  const d = Math.round(h / 24);
  return ar ? `من ${d} يوم` : `${d}d`;
}

function PostCard({ p, onOpen }: { p: RoomPost; onOpen: () => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  return (
    <li>
      <button className="rm-post" data-solved={p.solved} data-daily={!!p.daily} onClick={onOpen}>
        <span className="rm-who"><span className="rm-ava" aria-hidden>{p.emoji}</span><b>{p.name}</b>{p.hero && <span className="rm-hero" title={ar ? "من أبطال الدفعة" : "Batch hero"}>🏅</span>}{p.mine && <i>{ar ? "إنت" : "you"}</i>}<small>{ago(p.last_at, ar)}</small></span>
        {p.subject && <span className="rm-subj">{p.subject}{p.topic ? ` · ${p.topic}` : ""}</span>}
        <span className="rm-body" dir="auto">{p.body.length > 240 ? p.body.slice(0, 240) + "…" : p.body}</span>
        <span className="rm-meta">
          <span>💬 {p.replies}</span>
          <span>👍 {p.votes}</span>
          {p.solved && <span className="rm-ok">✅ {ar ? "اتحلّت" : "solved"}</span>}
          {p.ai && <span>🤖</span>}
          {!p.replies && <span className="rm-wait">{ar ? "مستني رد" : "waiting"}</span>}
        </span>
      </button>
    </li>
  );
}

function Composer({ scope, subjects, ask, onPosted }: { scope: RoomScope; subjects: string[]; ask?: { subject: string; topic: string }; onPosted: (id: string) => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  // From «💬 اسأل دفعتك» on a topic: the question is started, the student only adds what's stuck.
  const [body, setBody] = useState(ask ? tr(`حد فاهم «${ask.topic}»؟ واقف معايا في `, `Does anyone get «${ask.topic}»? I'm stuck on `) : "");
  const [subj, setSubj] = useState(ask?.subject ?? "");
  const [topic, setTopic] = useState(ask?.topic ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [focus, setFocus] = useState(!!ask);
  const send = async () => {
    if (busy || body.trim().length < 3) return;
    setBusy(true); setErr(null);
    try {
      const { id } = await roomPost(scope, subj, body, topic);
      setBody(""); setSubj(""); setTopic(""); setFocus(false);
      onPosted(id);
    } catch (e) {
      setErr(roomErrorText(e instanceof ApiError ? e.code : "generic", ar));
    } finally { setBusy(false); }
  };
  const ideas = [tr("حد فاهم … ؟", "Does anyone get … ?"), tr("الدكتور قال إيه عن شكل الامتحان؟", "What did the lecturer say about the exam format?"), tr("إيه أصعب جزء في المادة دي؟", "What's the hardest part of this subject?")];
  return (
    <div className="rm-compose" data-open={focus || !!body}>
      {topic && <p className="rm-topic-tag">🎯 {topic} <button type="button" aria-label={tr("شيل الموضوع", "Remove topic")} onClick={() => setTopic("")}>×</button></p>}
      <textarea dir="auto" autoFocus={!!ask} rows={focus || body ? 3 : 1} maxLength={1200} value={body} onFocus={() => setFocus(true)} onChange={(e) => setBody(e.target.value)}
        placeholder={scope === "batch" ? tr("اسأل دفعتك… من غير ما حد يعرف إنت مين", "Ask your batch… anonymously") : tr("اسأل كل طلاب توقّع…", "Ask every student…")} />
      {(focus || body) && (
        <>
          {!body && <div className="rm-ideas">{ideas.map((i) => <button key={i} type="button" onClick={() => setBody(i.replace("…", "").trim() + " ")}>{i}</button>)}</div>}
          <div className="rm-compose-row">
            <input dir="auto" list="rm-subjects" maxLength={60} value={subj} onChange={(e) => setSubj(e.target.value)} placeholder={tr("المادة (اختياري)", "Subject (optional)")} />
            <datalist id="rm-subjects">{subjects.map((s) => <option key={s} value={s} />)}</datalist>
            <button className="btn primary" disabled={busy || body.trim().length < 3} onClick={send}>{busy ? "…" : tr("انشر 🔒", "Post 🔒")}</button>
          </div>
        </>
      )}
      {err && <p className="error" role="alert">{err}</p>}
    </div>
  );
}

function Thread({ id, onBack, onUpgrade }: { id: string; onBack: () => void; onUpgrade: () => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const tr = (a: string, e: string) => (ar ? a : e);
  const [t, setT] = useState<RoomThread | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async (quiet = false) => {
    try { setT(await roomThread(id)); if (!quiet) setErr(null); }
    catch (e) { if (!quiet) setErr(roomErrorText(e instanceof ApiError ? e.code : "generic", ar)); }
  }, [id, ar]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const iv = setInterval(() => { if (document.visibilityState === "visible") void load(true); }, 10_000);
    return () => clearInterval(iv);
  }, [load]);

  const fail = (e: unknown) => {
    const code = e instanceof ApiError ? e.code : "generic";
    setNote(roomErrorText(code, ar));
    if (code === "quota_exceeded") onUpgrade();
  };
  const send = async () => {
    if (busy || !reply.trim()) return;
    setBusy(true); setNote(null);
    try { await roomReply(id, reply); setReply(""); await load(true); setTimeout(() => endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }), 50); }
    catch (e) { fail(e); } finally { setBusy(false); }
  };
  const askAi = async () => {
    setAiBusy(true); setNote(null);
    try { await roomAi(id); await load(true); } catch (e) { fail(e); } finally { setAiBusy(false); }
  };
  const vote = async (target: string) => {
    try {
      const r = await roomVote(target);
      setT((x) => x && (x.post.id === target ? { ...x, post: { ...x.post, ...r } } : { ...x, replies: x.replies.map((y) => (y.id === target ? { ...y, ...r } : y)) }));
    } catch (e) { fail(e); }
  };
  const report = async (target: string) => {
    if (!confirm(tr("تبلّغ عن الرسالة دي؟ لو 3 بلّغوا هتختفي لحد ما الإدارة تراجعها.", "Report this? After 3 reports it's hidden for review."))) return;
    try { await roomReport(target, ""); setNote(tr("شكرًا — وصلنا البلاغ 🙏", "Thanks — reported 🙏")); } catch (e) { fail(e); }
  };
  const remove = async (target: string) => {
    if (!confirm(tr("تمسح رسالتك؟", "Delete your message?"))) return;
    try { await roomDelete(target); if (t?.post.id === target) onBack(); else await load(true); } catch (e) { fail(e); }
  };
  const solve = async (replyId: string) => {
    try { await roomSolve(id, replyId); await load(true); } catch (e) { fail(e); }
  };

  if (err) return <main className="screen stack-lg rm"><button className="link-btn" onClick={onBack}>→ {tr("رجوع", "Back")}</button><p className="error">{err}</p></main>;
  if (!t) return <main className="screen stack-lg rm"><div className="rm-skel" aria-busy="true"><span /><span /></div></main>;
  const p = t.post;
  const hasAi = t.replies.some((r) => r.ai);
  const humans = t.replies.filter((r) => !r.ai).length;
  return (
    <main className="screen stack-lg rm">
      <button className="link-btn rm-back" onClick={onBack}>→ {tr("رجوع للأوضة", "Back to the room")}</button>
      <article className="rm-q" data-daily={!!p.daily}>
        <span className="rm-who"><span className="rm-ava" aria-hidden>{p.emoji}</span><b>{p.name}</b>{p.hero && <span className="rm-hero">🏅</span>}{p.mine && <i>{tr("إنت", "you")}</i>}<small>{ago(p.created_at, ar)}</small></span>
        {p.subject && <span className="rm-subj">{p.subject}{p.topic ? ` · ${p.topic}` : ""}</span>}
        <p className="rm-body" dir="auto">{p.body}</p>
        <Actions mine={p.mine} votes={p.votes} voted={p.voted} onVote={() => vote(p.id)} onReport={() => report(p.id)} onDelete={() => remove(p.id)} />
      </article>

      {!hasAi && !p.daily && (
        <button className="rm-ai-btn" disabled={aiBusy} onClick={askAi}>
          {aiBusy ? tr("🤖 توقّع بيكتب الإجابة…", "🤖 Tawaqqa is writing…") : humans ? tr("🤖 خلّي توقّع يضيف إجابته كمان", "🤖 Add Tawaqqa's answer too") : tr("🤖 محدش رد لسه؟ خلّي توقّع يجاوب", "🤖 No answer yet? Let Tawaqqa answer")}
          <small>{tr("بتتحسب سؤال واحد من أسئلة المدرّس بتاعتك", "Counts as one of your tutor questions")}</small>
        </button>
      )}

      <ul className="rm-replies">
        {t.replies.map((r) => (
          <li key={r.id} className="rm-reply" data-ai={r.ai} data-best={r.best}>
            <span className="rm-who">
              <span className="rm-ava" aria-hidden>{r.emoji}</span><b>{r.name}</b>{r.hero && <span className="rm-hero" title={tr("من أبطال الدفعة", "Batch hero")}>🏅</span>}
              {r.op && <i>{tr("صاحب السؤال", "asker")}</i>}{r.mine && <i>{tr("إنت", "you")}</i>}
              <small>{ago(r.created_at, ar)}</small>
              {r.best && <span className="rm-ok">✅ {tr("ده الحل", "the answer")}</span>}
            </span>
            <p className="rm-body" dir="auto">{r.body}</p>
            <div className="rm-actions">
              <Actions mine={r.mine} ai={r.ai} votes={r.votes} voted={r.voted} onVote={() => vote(r.id)} onReport={() => report(r.id)} onDelete={() => remove(r.id)} />
              {t.owner && !r.mine && <button className="rm-solve" aria-pressed={r.best} onClick={() => solve(r.id)}>{r.best ? tr("✅ ده الحل", "✅ Answer") : tr("✔️ ده حل سؤالي", "✔️ Mark as answer")}</button>}
            </div>
          </li>
        ))}
      </ul>
      <div ref={endRef} />
      {note && <p className="rm-note" role="status">{note}</p>}

      <div className="rm-compose rm-reply-box" data-open="true">
        <textarea dir="auto" rows={2} maxLength={2000} value={reply} onChange={(e) => setReply(e.target.value)} placeholder={p.mine ? tr("وضّح سؤالك أو اشكر اللي ساعدك…", "Clarify or thank whoever helped…") : tr("ساعده — اكتب اللي تعرفه، من غير اسمك 🔒", "Help out — anonymously 🔒")} />
        <div className="rm-compose-row"><span className="rm-hint">{tr("حاول تشرح الطريقة، مش الإجابة بس 💡", "Explain the method, not just the answer 💡")}</span><button className="btn primary" disabled={busy || !reply.trim()} onClick={send}>{busy ? "…" : tr("رد", "Reply")}</button></div>
      </div>
    </main>
  );
}

function Actions({ mine, ai, votes, voted, onVote, onReport, onDelete }: { mine: boolean; ai?: boolean; votes: number; voted: boolean; onVote: () => void; onReport: () => void; onDelete: () => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  return (
    <span className="rm-acts">
      <button className="rm-vote" aria-pressed={voted} disabled={mine} onClick={onVote} title={ar ? "مفيد" : "Helpful"}>👍 {votes || ""} <span>{ar ? "مفيد" : "Helpful"}</span></button>
      {mine ? <button className="rm-mini" onClick={onDelete}>🗑️ {ar ? "امسح" : "Delete"}</button> : !ai && <button className="rm-mini" onClick={onReport}>🚩 {ar ? "بلّغ" : "Report"}</button>}
    </span>
  );
}
