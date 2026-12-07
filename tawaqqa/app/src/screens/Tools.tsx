import { useEffect, useRef, useState } from "react";
import { useNavState } from "../lib/nav";
import { compressImage, scan, ApiError, type ScanNotes } from "../lib/api";
import { overview, todayItems } from "../lib/stats";
import { saveParent } from "../lib/cloudData";
import { cloud, normalizeEgyptPhone } from "../lib/supabase";
import { waLink } from "../lib/config";
import type { SavedAnalysis } from "../lib/types";
import { Mascot } from "../ui/art";
import { Focus } from "./Focus";
import { Calculators } from "./Calculators";
import { BookTool } from "./BookTool";
import { GradeBox } from "./GradeBox";
import { LectureTool } from "./LecturePage";
import { useT } from "../ui/context";

type ToolId = "scan" | "nafas" | "parent" | "focus" | "calc" | "book" | "grade" | "lecture" | null;

export function Tools(props: {
  items: SavedAnalysis[];
  name: string;
  parent: { phone: string | null; consent: boolean };
  onParentSaved: (phone: string | null, consent: boolean) => void;
  onOpen: (id: string, tab: "exam" | "summary") => void;
  onChange?: (a: SavedAnalysis) => void;
  onNav?: (to: "progress" | "bank" | "suggestions") => void;
  initial?: ToolId;
  bookJobId?: string;
  /** A whole book picked in «ابدأ بموادك»: reading starts on arrival. */
  bookFile?: File;
  resumeReading?: boolean;
  onAttempt?: (id: string) => void;
}) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  // Opening a tool is one step: back returns to the tools list (lib/nav.ts).
  const [tool, setTool] = useNavState<ToolId>(props.initial ?? null);

  if (tool === "scan") return <ScanTool onBack={() => setTool(null)} />;
  if (tool === "book") return <main className="screen stack-lg"><BookTool resumeReading={props.resumeReading} onAttempt={props.onAttempt} jobId={props.bookJobId} initialFile={props.bookFile} onBack={() => setTool(null)} /></main>;
  if (tool === "grade")
    return (
      <main className="screen stack-lg">
        <button className="link-btn" style={{ justifySelf: "start" }} onClick={() => setTool(null)}>{tr("← الأدوات", "← Tools")}</button>
        <h2 style={{ fontSize: 24 }}>✍️ {tr("صحّحلي إجابتي", "Grade my answer")}</h2>
        <p className="muted small">{tr("اكتب السؤال، حل على ورقة زي الامتحان، وصوّر إجابتك — هنصححها زي المصحح بالظبط ونقولك ناقصك إيه.", "Type the question, answer on paper, photograph it — graded like a real examiner.")}</p>
        <GradeBox question="" editable />
      </main>
    );
  if (tool === "lecture") return <LectureTool items={props.items} onChange={props.onChange} onBack={() => setTool(null)} />;
  if (tool === "calc") return <Calculators onBack={() => setTool(null)} level={props.items[0]?.result.meta.level ?? "thanaweya"} />;
  if (tool === "focus") return <Focus subjects={[...new Set(props.items.map((x) => x.result.meta.subject))]} onBack={() => setTool(null)} />;
  if (tool === "nafas") return <Nafas items={props.items} onBack={() => setTool(null)} />;
  if (tool === "parent") return <ParentReport {...props} onBack={() => setTool(null)} />;

  const first = props.items[0];
  const tiles = [
    { id: "progress" as const, emoji: "📈", title: tr("تقدّمي وإنجازاتي", "My progress"), body: tr("ذاكرت قد إيه، وخلّصت إيه، وسلسلة أيامك، وشاراتك.", "Study time, completed tasks, streaks and badges.") },
    { id: "suggest" as const, emoji: "💡", title: tr("اقترح علينا", "Suggest an idea"), body: tr("عندك فكرة أو مشكلة؟ اكتبها وصوّت على اقتراحات زمايلك — بنبني اللي الطلاب عايزينه.", "Got an idea or a problem? Post it and vote — we build what students ask for.") },
    { id: "library" as const, emoji: "📚", title: tr("مكتبة المادة", "Course library"), body: tr("محاضرات وامتحانات قديمة وتوصيف مقررات لكل جامعة وكلية — من دفعتك.", "Lectures, past exams and syllabi by your batch.") },
    { id: "lecture" as const, emoji: "🎙️", title: tr("سجّل المحاضرة", "Record the lecture"), body: tr("سجّل المحاضرة من موبايلك أو ارفع فويس واتساب: هنكتبها، ونلخّصها، ونطلعلك كل لحظة الدكتور قال فيها «مهم» بالدقيقة.", "Record or upload a lecture: transcript, summary and every moment the lecturer said 'important', with timestamps.") },
    { id: "focus" as const, emoji: "🎧", title: tr("وضع التركيز", "Focus mode"), body: tr("جلسات تركيز 25 أو 45 دقيقة بعدّاد، والشاشة فاضلة منورة، وكل دقيقة بتتحسب في تقدّمك وإنجازاتك.", "25/45-minute focus sessions that keep the screen on and count toward your progress.") },
    { id: "grade" as const, emoji: "✍️", title: tr("صحّحلي", "Grade my answer"), body: tr("حل السؤال المقالي أو المسألة على ورقة، صوّرها، وخد درجتك وناقصك إيه والإجابة النموذجية بأسلوب الامتحان.", "Answer on paper, photograph it, get marks, what's missing and the full-mark answer.") },
    { id: "book" as const, emoji: "📘", title: tr("لخّص كتابك", "Summarise your book"), body: tr("ارفع كتابك أو صوّر الفصول: خريطة فصول، ملخصات، مصطلحات، وأسئلة متوقعة.", "Upload your book or chapter photos: chapter map, summaries, likely questions.") },
    { id: "calc" as const, emoji: "🧮", title: tr("حاسبة المجموع والـ GPA", "Grade & GPA calculator"), body: tr("مجموع الثانوية ونسبتك وناقصك كام للهدف، وGPA الجامعة والتراكمي ولازم تجيب كام الترم ده.", "Thanaweya total & what you still need; university GPA, cumulative and what-if.") },
    { id: "scan" as const, emoji: "📸", title: tr("صوّرها وخلاص", "Snap & clean"), body: tr("صوّر الشيتات والملخصات بخط وحش، وخدها ملف نضيف مرتّب جاهز للطباعة.", "Photograph messy sheets and get a clean, organised printable document.") },
    { id: "challenge" as const, emoji: "🏆", title: tr("تحدّي الدفعة", "Class challenge"), body: tr("حوّل امتحانك التجريبي للينك تحدي وابعته لجروب الدفعة. مين هيقفل؟", "Turn your mock exam into a challenge link for your class group.") },
    { id: "sheet" as const, emoji: "📄", title: tr("ورقة الصفحة الواحدة", "One-page sheet"), body: tr("أهم حاجة في المادة في ورقة A4 واحدة مرتبة بالاحتمال، تطبعها بجنيهين.", "The highest-yield points on one A4 page, ordered by likelihood.") },
    { id: "parent" as const, emoji: "👨‍👩‍👦", title: tr("تقرير الأهل", "Parent report"), body: tr("تقرير أسبوعي هادي لماما أو بابا على الواتساب: ذاكرت قد إيه وخلّصت إيه.", "A calm weekly WhatsApp update for your parents.") },
    { id: "nafas" as const, emoji: "🫁", title: tr("نَفَس", "Breathe"), body: tr("متوتر؟ دقيقتين تنفّس، وبعدين حاجتين بس تعملهم النهارده.", "Stressed? Two minutes of breathing, then just two things for today.") },
  ];

  return (
    <main className="screen wide stack-lg">
      <h2 style={{ fontSize: 24 }}>{tr("أدوات توقّع", "Tawaqqa tools")}</h2>
      <div className="tools-grid">
        {tiles.map((x) => (
          <button
            key={x.id}
            className="card tool-tile"
            onClick={() => {
              if (x.id === "progress" || x.id === "library" || x.id === "suggest") {
                props.onNav?.(x.id === "progress" ? "progress" : x.id === "suggest" ? "suggestions" : "bank");
                return;
              }
              if (x.id === "challenge" || x.id === "sheet") {
                if (first) props.onOpen(first.result.id, x.id === "challenge" ? "exam" : "summary");
                return;
              }
              setTool(x.id);
            }}
            disabled={(x.id === "challenge" || x.id === "sheet") && !first}
          >
            <span className="tool-emoji" aria-hidden>{x.emoji}</span>
            <b>{x.title}</b>
            <span className="muted small">{x.body}</span>
            {(x.id === "challenge" || x.id === "sheet") && !first && <span className="tiny muted">{tr("محتاج تحليل مادة الأول", "Analyze a subject first")}</span>}
          </button>
        ))}
      </div>
    </main>
  );
}

/* ───────────── «صوّرها وخلاص» ───────────── */

function ScanTool({ onBack }: { onBack: () => void }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState<ScanNotes | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const cam = useRef<HTMLInputElement>(null);
  const pick = useRef<HTMLInputElement>(null);

  const add = async (list: FileList | null) => {
    if (!list) return;
    const prepared = await Promise.all(Array.from(list).slice(0, 10 - files.length).map((f) => compressImage(f, 2000, 0.85)));
    setFiles((xs) => [...xs, ...prepared].slice(0, 10));
  };

  async function run() {
    setBusy(true);
    setErr(null);
    try {
      setNotes(await scan(files, lang));
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      setErr(code === "rate_limited" ? tr("استخدمت الأداة كتير الساعة دي. جرّب كمان شوية.", "Too many scans this hour. Try later.") : tr("مقدرناش نقرأ الصور. جرّب صور أوضح.", "Couldn't read the images. Try clearer photos."));
    } finally {
      setBusy(false);
    }
  }

  if (notes) {
    return (
      <main className="screen stack-lg">
        <div className="row between no-print">
          <button className="link-btn" onClick={() => setNotes(null)}>{tr("رجوع", "Back")}</button>
          <button className="btn primary" onClick={() => window.print()}>{tr("اطبع / احفظ PDF", "Print / save PDF")}</button>
        </div>
        <article className="card print-area doc" dir={notes.language === "ar" ? "rtl" : "ltr"}>
          <h1>{notes.title}</h1>
          {notes.sections.map((s, i) => (
            <section key={i}>
              <h2>{s.heading}</h2>
              {s.paragraphs.map((p, j) => <p key={j}>{p}</p>)}
              {s.definitions.length > 0 && (
                <dl>{s.definitions.map((d, j) => <div key={j}><dt>{d.term}</dt><dd>{d.meaning}</dd></div>)}</dl>
              )}
              {s.formulas.map((f, j) => <div key={j} className="formula" dir="ltr">{f}</div>)}
              {s.bullets.length > 0 && <ul>{s.bullets.map((b, j) => <li key={j}>{b}</li>)}</ul>}
            </section>
          ))}
          <footer className="doc-foot">{tr("اتعمل بـ توقّع — صوّرها وخلاص", "Made with Tawaqqa")}</footer>
        </article>
        {notes.unclear.length > 0 && (
          <div className="banner no-print">
            <b>{tr("أجزاء مش واضحة:", "Unclear parts:")}</b>
            <ul>{notes.unclear.map((u, i) => <li key={i}>{u}</li>)}</ul>
          </div>
        )}
      </main>
    );
  }

  return (
    <main className="screen stack-lg">
      <button className="link-btn" onClick={onBack}>{tr("← الأدوات", "← Tools")}</button>
      <h2 style={{ fontSize: 24 }}>📸 {tr("صوّرها وخلاص", "Snap & clean")}</h2>
      <p className="muted">{tr("صوّر لحد 10 صفحات (شيتات، ملخص صاحبك، صور واتساب). هنقرأ الخط حتى لو وحش، ونرتبه في ملف نضيف. لو في جزء مش مقروء هنقولك بدل ما نخمّن.", "Snap up to 10 pages. We read even messy handwriting and tidy it into a clean document — and tell you what we couldn't read instead of guessing.")}</p>
      <div className="row">
        <button className="btn" style={{ flex: 1 }} onClick={() => cam.current?.click()}>{tr("صوّر صفحة", "Snap a page")}</button>
        <button className="btn" style={{ flex: 1 }} onClick={() => pick.current?.click()}>{tr("اختار صور", "Choose photos")}</button>
      </div>
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      <input ref={pick} type="file" accept="image/*,application/pdf" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      {files.length > 0 && (
        <div className="thumbs">
          {files.map((f, i) => (
            <button key={i} className="thumb" title={f.name} onClick={() => setFiles((xs) => xs.filter((_, j) => j !== i))} style={f.type.startsWith("image/") ? { backgroundImage: `url(${URL.createObjectURL(f)})` } : undefined}>
              {f.type.startsWith("image/") ? "" : "PDF"}
            </button>
          ))}
        </div>
      )}
      {err && <div className="error">{err}</div>}
      <button className="btn primary block" disabled={files.length === 0 || busy} onClick={run}>
        {busy ? tr("بنقرأ الصفحات…", "Reading pages…") : tr(`نضّف ${files.length || ""} صفحة`, `Clean ${files.length || ""} page(s)`)}
      </button>
    </main>
  );
}

/* ───────────── «نَفَس» ───────────── */

function Nafas({ items, onBack }: { items: SavedAnalysis[]; onBack: () => void }) {
  const { t, lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [phase, setPhase] = useState(0); // 0 inhale 4s, 1 hold 4s, 2 exhale 6s
  const [elapsed, setElapsed] = useState(0);
  const total = 120;
  useEffect(() => {
    const id = setInterval(() => setElapsed((e) => Math.min(total, e + 1)), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    const cycle = elapsed % 14;
    setPhase(cycle < 4 ? 0 : cycle < 8 ? 1 : 2);
  }, [elapsed]);
  const done = elapsed >= total;
  const two = todayItems(items).filter((x) => !x.done).slice(0, 2);

  return (
    <main className="screen stack-lg" style={{ textAlign: "center" }}>
      <button className="link-btn" style={{ justifySelf: "start" }} onClick={onBack}>{tr("← الأدوات", "← Tools")}</button>
      {!done ? (
        <>
          <div className={`breath p${phase}`} aria-hidden />
          <h2 aria-live="polite">{[tr("خُد نفس… شهيق", "Breathe in…"), tr("اثبت…", "Hold…"), tr("طلّع الهوا براحة… زفير", "Breathe out slowly…")][phase]}</h2>
          <p className="muted">{tr(`فاضل ${total - elapsed} ثانية. إنت كويس، وده طبيعي.`, `${total - elapsed}s left. You're okay — this is normal.`)}</p>
          <button className="link-btn muted-link" onClick={() => setElapsed(total)}>{tr("تخطّي", "Skip")}</button>
        </>
      ) : (
        <>
          <Mascot className="mascot" />
          <h2>{tr("برافو عليك 💜 النهارده هتعمل الحاجتين دول بس", "Well done 💜 Today, just these two things")}</h2>
          <div className="stack" style={{ textAlign: "start" }}>
            {two.length === 0 && <p className="muted">{tr("مفيش مهام النهارده. اخرج اتمشى شوية واشرب مية.", "No tasks today. Take a walk and drink some water.")}</p>}
            {two.map((x) => (
              <div key={x.analysisId + x.task.id} className="card">
                <b>{x.subject}</b>
                <div className="muted small">{x.topicName || (x.task.kind === "mock" ? t.task_mock : t.task_summary)} · {t.minutes(Math.min(x.task.minutes, 40))}</div>
              </div>
            ))}
          </div>
          <p className="muted small">{tr("ذاكر 25 دقيقة وريّح 5. النوم الكويس بيثبّت المذاكرة أكتر من السهر.", "Study 25 min, rest 5. Good sleep locks in learning better than all-nighters.")}</p>
          <div className="card stack" style={{ textAlign: "start" }}>
            <b>{tr("لو حاسس إن الموضوع أكبر من التوتر العادي، كلّم حد:", "If it feels bigger than normal stress, talk to someone:")}</b>
            <span className="small">{tr("• خط نجدة الطفل (لأقل من 18 سنة): ", "• Child helpline (under 18): ")}<a href="tel:16000">16000</a></span>
            <span className="small">{tr("• أو كلّم حد بتثق فيه من أهلك أو صحابك.", "• Or talk to someone you trust.")}</span>
          </div>
        </>
      )}
    </main>
  );
}

/* ───────────── «فلوسك راحت فين؟» parent report ───────────── */

function ParentReport(props: { items: SavedAnalysis[]; name: string; parent: { phone: string | null; consent: boolean }; onParentSaved: (p: string | null, c: boolean) => void; onBack: () => void }) {
  const { t, lang } = useT();
  const tr = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [phone, setPhone] = useState(props.parent.phone ?? "");
  const [consent, setConsent] = useState(props.parent.consent);
  const [saved, setSaved] = useState(false);
  const o = overview(props.items, "week");
  const normalized = normalizeEgyptPhone(phone);
  const name = props.name || tr("ابنكم/بنتكم", "your child");

  const subjects = o.breakdown.filter(([n]) => n !== "__other").map(([n, m]) => `• ${n}: ${t.fmt_hm(m)}`).join("\n");
  const text =
    lang === "ar"
      ? `السلام عليكم 👋\nده تقرير ${name} الأسبوعي من منصة توقّع:\n\n⏱ وقت المذاكرة: ${t.fmt_hm(o.minutes)}\n✅ مهام خلصت: ${o.sessions}\n🔥 أيام متتالية: ${o.streak}\n📈 مستوى الإتقان: ${o.mastery}%\n${subjects ? `\nالمواد:\n${subjects}\n` : ""}\nشكرًا لدعمكم 💜`
      : `Hello 👋\nHere is ${name}'s weekly report from Tawaqqa:\n\n⏱ Study time: ${t.fmt_hm(o.minutes)}\n✅ Tasks done: ${o.sessions}\n🔥 Day streak: ${o.streak}\n📈 Mastery: ${o.mastery}%\n${subjects ? `\nSubjects:\n${subjects}\n` : ""}\nThanks for your support 💜`;

  return (
    <main className="screen stack-lg">
      <button className="link-btn" onClick={props.onBack}>{tr("← الأدوات", "← Tools")}</button>
      <h2 style={{ fontSize: 24 }}>👨‍👩‍👦 {tr("تقرير الأهل", "Parent report")}</h2>
      <p className="muted">{tr("إنت اللي بتقرر تبعت إيه ولمين. التقرير فيه أرقام بس، من غير مقارنات ومن غير أي تفاصيل خاصة.", "You decide what to send and to whom. Just numbers — no comparisons, nothing private.")}</p>
      <pre className="card report-preview">{text}</pre>
      <label className="field">
        <span>{tr("رقم واتساب ولي الأمر", "Parent's WhatsApp")}</span>
        <input className="input" dir="ltr" style={{ textAlign: "left" }} inputMode="tel" value={phone} onChange={(e) => { setPhone(e.target.value); setSaved(false); }} placeholder="01xxxxxxxxx" />
      </label>
      <label className="check">
        <input type="checkbox" checked={consent} onChange={(e) => { setConsent(e.target.checked); setSaved(false); }} />
        <span>{tr("أنا موافق إن التقرير ده يتبعت لولي أمري.", "I agree to share this report with my parent.")}</span>
      </label>
      <div className="row wrap" style={{ gap: 10 }}>
        <a
          className="btn wa-btn"
          aria-disabled={!normalized || !consent}
          href={normalized && consent ? waLink(normalized.replace("+", ""), text) : undefined}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => { if (!normalized || !consent) e.preventDefault(); }}
          style={{ opacity: normalized && consent ? 1 : 0.5 }}
        >
          {tr("ابعته على واتساب", "Send on WhatsApp")}
        </a>
        {cloud && (
          <button
            className="btn"
            disabled={!consent || (!!phone && !normalized)}
            onClick={async () => {
              await saveParent(normalized, consent);
              props.onParentSaved(normalized, consent);
              setSaved(true);
            }}
          >
            {saved ? tr("اتحفظ ✓", "Saved ✓") : tr("احفظ الرقم للتقارير الجاية", "Save for next weeks")}
          </button>
        )}
      </div>
    </main>
  );
}
