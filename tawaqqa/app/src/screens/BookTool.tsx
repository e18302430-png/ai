import { bookmarkKey, readBookmark, type ReadingBookmark } from "../lib/readingBookmark";
import { ownBookActivity, type BookActivity } from "../lib/myBooks";
import { ChapterWorkspace } from "../ui/ChapterWorkspace";
import { BookEditions } from "../ui/BookEditions";
import { ReadingListEditor } from "../ui/ReadingList";
import { BookCards, type BookCard } from "../ui/BookCards";
import { chapterPassages, earlierDefinitions, searchChapters } from "../lib/chapterSearch";
import { useEffect, useRef, useState } from "react";
import { startChapterQuiz, type ActiveLearnAttempt, bookFinish, bookJob, bookPart, bookStart, prepareDocument, modeOf, summarizeBook, ApiError, BOOK_MAX_MB, type BookJob } from "../lib/api";
import { cloud } from "../lib/supabase";
import { runPool } from "../lib/pool";
import type { BookGuide, SavedAnalysis } from "../lib/types";
import { Paywall } from "../ui/Paywall";
import { useT } from "../ui/context";

/**
 * «لخّص كتابك» — the student uploads THEIR OWN book (the one their professor or school
 * assigned): a PDF, or photos of the chapters. We return a chapter map, summaries, key terms,
 * and the questions most likely to be asked — linked to the subject's prediction map.
 * Cloud: ONE whole-book PDF (≤ 50 MB) is split on the server into parts, each part summarised, then merged
 * into one map — progress is saved, so it resumes after closing the app. Photos still go in one batch.
 */
const JOB_KEY = "tq-bookjob";
/** Page ranges read at the same time. Each range is one AI call of up to 120 pages. */
const BOOK_LANES = 3;
export function BookTool({ item, onChange, onUpgrade, onBack, jobId, onAttempt, resumeReading, initialFile, onAsk }: { onAsk?: (seed: string) => void; initialFile?: File; resumeReading?: boolean; onAttempt?: (id: string) => void; jobId?: string; item?: SavedAnalysis; onChange?: (a: SavedAnalysis) => void; onUpgrade?: () => void; onBack?: () => void }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const [ranges, setRanges] = useState<BookJob["parts"]>([]);
  const [firstRange, setFirstRange] = useState(0);
  const [reading, setReading] = useState<number[]>([]);
  const [eta, setEta] = useState<{ leftMin: number | null } | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(!!jobId);
  const [err, setErr] = useState<string | null>(null);
  const [guide, setGuide] = useState<(BookGuide & { id?: string }) | null>(item?.extras?.books?.[0] ?? null);
  const [prog, setProg] = useState<{ done: number; total: number; pages: number } | null>(null);
  const [pending, setPending] = useState<{ id: string; name: string } | null>(() => {
    if (jobId) return null;
    try {
      return JSON.parse(localStorage.getItem(JOB_KEY) || "null");
    } catch {
      return null;
    }
  });
  const pick = useRef<HTMLInputElement>(null);
  const cam = useRef<HTMLInputElement>(null);
  // «📘 كتبك»: every book this student already read stays one tap away (nothing is lost by a mis-tap).
  const [mine, setMine] = useState<BookActivity[]>([]);
  useEffect(() => {
    if (!cloud || initialFile) return;
    let alive = true;
    void ownBookActivity().then((list) => { if (alive) setMine(list); }).catch(() => {});
    return () => { alive = false; };
  }, [guide?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const openMine = async (id: string) => {
    setBusy(true); setErr(null);
    try {
      const job = await bookJob(id);
      if (job.status === "done" && job.book) { setGuide({ ...job.book, id: job.id }); setPending(null); setRanges([]); }
      else if (job.status === "running") {
        const p = { id: job.id, name: job.name ?? "" };
        try { localStorage.setItem(JOB_KEY, JSON.stringify(p)); } catch { /* state is enough */ }
        setPending(p); setGuide(null);
        await drive(job);
      }
    } catch {
      setErr(tr("مقدرناش نفتح الكتاب دلوقتي. جرّب تاني بعد شوية — هو محفوظ.", "Couldn't open the book now. Try again shortly — it's saved."));
    } finally { setBusy(false); setProg(null); }
  };
  // Came back to an unfinished book: keep reading on its own (no «كمّل» button to find).
  const autoResumed = useRef(false);

  useEffect(() => {
    if (!jobId) return;
    let alive = true;
    void bookJob(jobId).then((job) => {
      if (!alive) return;
      if (job.status === "done" && job.book) setGuide({ ...job.book, id: job.id });
      else if (job.status === "running") {
        setRanges(job.parts);
        setPending({ id: job.id, name: job.name ?? "" });
        setProg({ done: job.parts.filter((part) => part.status === "done").length, total: job.parts.length, pages: job.pages });
      } else {
        setErr(lang === "ar" ? "تحليل الكتاب ده ما اكتملش. تقدر ترفع الملف من جديد." : "This book analysis didn’t finish. You can upload the file again.");
      }
    }).catch(() => {
      if (alive) setErr(lang === "ar" ? "تعذّر فتح الكتاب المحفوظ." : "The saved book couldn’t be opened.");
    }).finally(() => { if (alive) setBusy(false); });
    return () => { alive = false; };
  }, [jobId, lang]);

  const add = async (list: FileList | null) => {
    if (!list || busy) return;
    setErr(null);
    try {
      const ready = await Promise.all(Array.from(list).slice(0, 20 - files.length).map((file) => prepareDocument(file, 2000)));
      setFiles((current) => [...current, ...ready].slice(0, 20));
    } catch (error) {
      setErr(error instanceof ApiError && error.code === "image_convert"
        ? tr("المتصفح ما قدرش يحوّل الصورة. جرّب لقطة شاشة أو احفظها بصيغة JPG.", "Try a screenshot or save the photo as JPG.")
        : tr("اختار كتاب PDF أو صورة JPG أو PNG أو WebP.", "Choose a PDF, JPG, PNG, or WebP file."));
    }
  };

  const saveGuide = (g: BookGuide, id = crypto.randomUUID() as string) => {
    setGuide({ ...g, id });
    setFiles([]);
    if (item && onChange) onChange({ ...item, extras: { ...(item.extras ?? {}), books: [{ ...g, id, created_at: new Date().toISOString() }, ...(item.extras?.books ?? [])].slice(0, 10) } });
  };

  /** Runs (or resumes) a whole-book job part by part, then merges. */
  async function drive(job: BookJob) {
    const total = job.parts.length;
    let done = job.parts.filter((p) => p.status === "done").length;
    setProg({ done, total, pages: job.pages });
    setRanges(job.parts);
    const first = Math.max(0, Math.min(firstRange, total - 1));
    const order = job.parts.map((_, index) => index).filter((i) => job.parts[i].status !== "done")
      .sort((a, b) => Number(b === first) - Number(a === first));
    // Several page ranges are read at the same time (a 500-page book is ~5 ranges → ~2 rounds).
    const started = Date.now();
    let finished = 0;
    setEta({ leftMin: null });
    await runPool(order, BOOK_LANES, async (i) => {
      setReading((current) => [...current, i]);
      try {
      // Google's «high demand» (503) passes in a minute or two: be patient before calling a part failed.
      const WAIT = [5000, 15000, 40000];
      for (let attempt = 0; attempt <= WAIT.length; attempt++) {
        try {
          const { result } = await bookPart(job.id, i);
          setRanges((current) => current.map((part, index) => i === index ? { ...part, status: "done", result } : part));
          done++;
          finished++;
          setProg({ done, total, pages: job.pages });
          const remaining = order.length - finished;
          setEta({ leftMin: remaining > 0 ? Math.max(1, Math.ceil(((Date.now() - started) / finished) * Math.ceil(remaining / BOOK_LANES) / 60000)) : null });
          return;
        } catch (e) {
          const code = e instanceof ApiError ? e.code : "";
          if (code === "not_found") throw e;
          if (attempt === WAIT.length || !["upstream", "busy", "rate_limited", "network", "internal", "aborted", "timeout"].includes(code)) {
            setRanges((current) => current.map((part, index) => i === index ? { ...part, status: "failed" } : part));
            throw e;
          }
          await new Promise((r) => setTimeout(r, code === "rate_limited" ? Math.max(20000, WAIT[attempt]) : WAIT[attempt]));
        }
      }
      } finally {
        setReading((current) => current.filter((x) => x !== i));
      }
    });
    const g = await bookFinish(job.id);
    try {
      localStorage.removeItem(JOB_KEY);
    } catch {
      /* ignore */
    }
    setPending(null);
    setRanges([]);
    saveGuide(g, job.id);
  }

  async function runWhole(file: File, parentId?: string) {
    if (file.size > BOOK_MAX_MB * 1024 * 1024) return setErr(tr(`الكتاب أكبر من ${BOOK_MAX_MB} ميجا. اضغطه (مثلًا من موقع ilovepdf) أو قسّمه نصّين.`, `The book is over ${BOOK_MAX_MB} MB — compress or split it.`));
    setBusy(true);
    setErr(null);
    let started = false;
    try {
      const job = await bookStart(file, modeOf(item?.result, lang), item ? item.result.topics.map((t) => t.name) : [], item?.result.id, parentId);
      const p = { id: job.id, name: file.name };
      try {
        localStorage.setItem(JOB_KEY, JSON.stringify(p));
      } catch {
        /* ignore */
      }
      setPending(p);
      setFiles([]);
      setRanges(job.parts);
      setFirstRange(Math.max(0, job.parts.findIndex(part => part.status !== "done")));
      setGuide(null);
      setProg({ done: 0, total: job.parts.length, pages: job.pages });
      started = true;
      // The reading starts right away: no extra button between the upload and the analysis.
      await drive(job);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      if (started) {
        setErr(code === "quota_exceeded" ? "__paywall" : tr("وقف جزء من القراية. اضغط «كمّل» وهنكمّل من نفس المكان — اللي اتقرا محفوظ.", "A range stopped. Press Resume to continue — finished ranges are saved."));
        return;
      }
      setErr(code === "quota_exceeded" ? "__paywall" : code === "unreadable" ? tr("مقدرناش نفتح الـ PDF ده. لو متقفل بباسورد، افتحه واحفظه نسخة جديدة.", "Couldn't open this PDF.") : tr("حصلت مشكلة — تقدر تكمّل من مكان ما وقفت.", "Something went wrong — you can resume."));
    } finally {
      setBusy(false);
      setProg(null);
    }
  }

  // «ابدأ بموادك» hands over a whole book: start reading it right away, once.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!initialFile || autoStarted.current) return;
    autoStarted.current = true;
    void runWhole(initialFile);
  }, [initialFile]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (autoResumed.current || !pending || busy || initialFile || !cloud) return;
    autoResumed.current = true;
    void resume();
  }, [pending]); // eslint-disable-line react-hooks/exhaustive-deps

  async function resume() {
    if (!pending) return;
    setBusy(true);
    setErr(null);
    try {
      const job = await bookJob(pending.id);
      if (job.status === "done" && job.book) {
        saveGuide(job.book, job.id); setPending(null); setRanges([]);
      } else if (job.status === "running") await drive(job);
      else throw new ApiError("not_found");
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== "not_found") {
        setErr(tr("الاستكمال متاح. جرّب تاني لما الاتصال يرجع.", "Your job can still be resumed. Try again when the connection returns."));
        return;
      }
      try {
        localStorage.removeItem(JOB_KEY);
      } catch {
        /* ignore */
      }
      setPending(null);
      setErr(tr("الشغل القديم خلص أو اتلغى. ارفع الكتاب تاني.", "That job expired — upload the book again."));
    } finally {
      setBusy(false);
      setProg(null);
    }
  }

  async function run() {
    const pdfs = files.filter((f) => f.type === "application/pdf");
    if (cloud && pdfs.length === 1 && files.length === 1) return runWhole(pdfs[0]);
    setBusy(true);
    setErr(null);
    try {
      const topicNames = item ? item.result.topics.map((t) => t.name) : [];
      saveGuide(await summarizeBook(files, modeOf(item?.result, lang), topicNames));
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      setErr(code === "quota_exceeded" ? "__paywall" : code === "too_large" ? tr("الملفات كبيرة — ارفع الكتاب فصل فصل.", "Too large — upload chapter by chapter.") : code === "rate_limited" || code === "upstream" ? tr("خدمة التحليل مش متاحة دلوقتي. جرّب نفس الملفات بعد شوية.", "Analysis is unavailable. Try the same files again shortly.")
        : code === "unreadable" ? tr("مقدرناش نقرأ الكتاب. جرّب نسخة PDF سليمة أو صور أوضح.", "Couldn't read the book. Try a readable PDF or clearer photos.")
        : tr("تحليل الكتاب ما كملش. جرّب مرة تانية.", "Book analysis didn't finish. Try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      {onBack && <button className="link-btn" style={{ justifySelf: "start" }} onClick={onBack}>{tr("← الأدوات", "← Tools")}</button>}
      {!guide && !busy && mine.length > 0 && (
        <section className="card stack" style={{ gap: 8 }}>
          <b>📘 {tr("كتبك — محفوظة، مش محتاج ترفعها تاني", "Your books — saved, no need to upload again")}</b>
          {mine.slice(0, 8).map((b) => (
            <button key={b.id} className="btn" style={{ justifyContent: "space-between" }} onClick={() => void openMine(b.id)}>
              <span>{b.name || tr("كتاب PDF", "PDF book")} · {b.pages} {tr("صفحة", "pages")}</span>
              <span>{b.status === "done" ? tr("افتح ←", "Open →") : tr("كمّل ←", "Resume →")}</span>
            </button>
          ))}
        </section>
      )}
      <section className="card stack book-intake">
        <h3>{tr("حوّل كتابك لخريطة مذاكرة", "Turn your book into a study map")}</h3>
        <p className="muted small">
          {tr("ارفع الكتاب المقرر عليك إنت (PDF) أو صوّر الفصول — مش محتاج نكون عندنا كل الكتب. هنطلعلك خريطة الفصول، ملخص كل فصل، المصطلحات، والأسئلة المتوقعة", "Upload the book assigned to YOU (PDF) or photograph the chapters. You get a chapter map, summaries, key terms and likely questions")}
          {item ? tr(" — ومربوطة بخريطة توقّع المادة عشان تعرف أنهي فصل أهم.", " — linked to this subject's prediction map.") : "."}
          {" "}{cloud ? tr(`📚 ارفع الكتاب كله PDF واحد (لحد ${BOOK_MAX_MB} ميجا) — هنقسّمه ونحلله جزء جزء ونجمعه في خريطة واحدة، وتقدر تقفل التطبيق وتكمّل بعدين.`, `📚 Upload the WHOLE book as one PDF (up to ${BOOK_MAX_MB} MB) — we split, analyse and merge it; you can close the app and resume.`) : tr("الكتاب الكبير؟ ارفعه فصل فصل.", "Big book? Upload it chapter by chapter.")}
        </p>
        <div className="row">
          <button className="btn" style={{ flex: 1 }} disabled={busy} onClick={() => pick.current?.click()}>{tr("ارفع PDF أو صور", "Upload PDF / photos")}</button>
          <button className="btn" style={{ flex: 1 }} disabled={busy} onClick={() => cam.current?.click()}>{tr("صوّر صفحة", "Snap a page")}</button>
        </div>
        <input ref={pick} type="file" accept="application/pdf,image/*" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
        <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
        {files.length > 0 && <div className="stack small">
          {files.map((file, index) => <span key={index} dir="auto">{file.name} · {(file.size / 1024 / 1024).toFixed(1)} MB</span>)}
          <button className="link-btn muted-link" disabled={busy} onClick={() => setFiles([])}>{tr("امسح الاختيار", "Clear selection")}</button>
        </div>}
        {pending && ranges.length > 0 && <section className="stack">
          <h3>{tr("خريطة أجزاء الكتاب", "Book page ranges")}</h3>
          {!busy && ranges.some((part) => part.status !== "done") && <label className="field">{tr("ابدأ بأنهي صفحات؟", "Which pages should go first?")}
            <select className="input" value={ranges[firstRange]?.status === "done" ? ranges.findIndex((part) => part.status !== "done") : firstRange}
              onChange={(event) => setFirstRange(Number(event.target.value))}>
              {ranges.map((part, index) => part.status !== "done" && <option key={index} value={index}>{part.from}–{part.to}</option>)}
            </select></label>}
          {ranges.map((part, index) => <details key={index}>
            <summary>{tr("صفحات الملف", "File pages")} {part.from}–{part.to} · {part.reused ? tr("تحليل محفوظ من النسخة السابقة", "Reused from previous edition") : part.status === "done" ? tr("جاهزة للمذاكرة", "Ready to read") : part.status === "failed" ? tr("تحتاج إعادة محاولة", "Retry needed") : tr("بانتظار القراءة", "Awaiting analysis")}</summary>
            {part.result?.chapters.map((chapter, position) => <article key={position}><h4>{chapter.title}</h4><p>{chapter.summary}</p><ul>{chapter.key_points.map((point, j) => <li key={j}>{point}</li>)}</ul></article>)}
          </details>)}
        </section>}
        {pending && !busy && <div className="banner small row between wrap" style={{ gap: 8 }}><span>📘 {tr(`كتاب «${pending.name}» لسه ما خلصش`, `“${pending.name}” isn't finished`)}</span><button className="btn" onClick={resume}>{tr("كمّل من مكان ما وقفت", "Resume")}</button></div>}
        {pending && !busy && ranges.some((part) => part.status === "failed") &&
          <button className="btn" onClick={async () => {
            setBusy(true); setErr(null);
            try {
              const result = await bookFinish(pending.id);
              saveGuide(result, pending.id); setRanges([]); setPending(null);
              try { localStorage.removeItem(JOB_KEY); } catch { /* Session state is enough. */ }
            } catch (error) {
              if (error instanceof ApiError && error.code === "unreadable") {
                setRanges([]); setPending(null);
                try { localStorage.removeItem(JOB_KEY); } catch { /* Session state is enough. */ }
                setErr(tr("ما اتقراش أي جزء. راجع وضوح الملف قبل إعادة الرفع.", "No range was readable. Check the file before uploading again."));
              } else setErr(tr("تعذّر إنهاء المهمة. جرّب تاني.", "Could not finish the job. Please retry."));
            } finally { setBusy(false); }
          }}>{ranges.some((part) => part.status === "done") ? tr("أنهِ التحليل بالأجزاء المقروءة فقط", "Finish with the readable ranges only") : tr("أنهِ المحاولة غير المقروءة", "Close the unreadable attempt")}</button>}
        {prog && (
          <div className="stack book-live" role="status" style={{ gap: 8 }}>
            <b className="small">{tr(`اتقرا ${prog.done} من ${prog.total} أجزاء · ${prog.pages} صفحة · ${Math.min(BOOK_LANES, prog.total - prog.done) || 0} أجزاء بتتقرا مع بعض دلوقتي`, `${prog.done} of ${prog.total} ranges read · ${prog.pages} pages · ${Math.min(BOOK_LANES, prog.total - prog.done) || 0} reading in parallel`)}</b>
            <progress className="book-progress" value={prog.done} max={prog.total} aria-label={tr("الأجزاء المكتملة", "Completed parts")} />
            {ranges.length > 0 && <ol className="book-tiles" aria-label={tr("أجزاء الكتاب", "Book ranges")}>
              {ranges.map((part, index) => {
                const state = part.status === "done" ? "done" : part.status === "failed" ? "failed" : reading.includes(index) ? "reading" : "waiting";
                return <li key={index} data-state={state}><b dir="ltr">{part.from}–{part.to}</b><span>{state === "done" ? tr("✓ اتقرا", "✓ read") : state === "reading" ? tr("بيتقرا…", "reading…") : state === "failed" ? tr("محتاج إعادة", "retry") : tr("في الدور", "queued")}</span></li>;
              })}
            </ol>}
            {eta?.leftMin && prog.done < prog.total ? <span className="tiny">{tr(`⏱️ فاضل حوالي ${eta.leftMin} دقيقة`, `⏱️ About ${eta.leftMin} min left`)}</span> : null}
            <span className="tiny muted">{tr("تقدر تقفل الصفحة — كل جزء بيتحفظ أول ما يخلص، وترجع تكمّل من نفس المكان.", "You can close the page — each range is saved as soon as it's read; resume any time.")}</span>
          </div>
        )}
        <button className="btn primary" disabled={!files.length || busy} onClick={run}>{busy ? tr("بنجهّز خريطة الكتاب…", "Building your book map…") : tr("ابدأ تحليل الكتاب", "Analyse book")}</button>
        {err === "__paywall" ? (
          <Paywall compact headline={tr("استخدمت تلخيص الكتاب المجاني", "You've used the free book summary")} value={tr("المشتركين بيلخّصوا 15 كتاب أو فصل في الترم.", "Subscribers get 15 book/chapter summaries per term.")} cta={tr("لخّص كل كتبك", "Summarise all your books")} onUpgrade={onUpgrade} />
        ) : err ? <div className="error" role="alert">{err}</div> : null}
      </section>

      {guide && (
        <section className="stack print-area">
          <div className="row between wrap">
            <h3>{guide.title}</h3>
            <button className="btn no-print" onClick={() => window.print()}>{tr("اطبع / PDF", "Print / PDF")}</button>
          </div>
          {(guide.overview || (guide.highest_yield?.length ?? 0) > 0) && (
            <div className="card stack" style={{ gap: 6, borderColor: "var(--hl)" }}>
              {guide.pages ? <span className="pill" style={{ justifySelf: "start" }}>📚 {tr(`الملف · ${guide.pages} صفحة · ${guide.chapters.length} فصل`, `File · ${guide.pages} pages · ${guide.chapters.length} chapters`)}</span> : null}
              {guide.overview && <p className="small" style={{ margin: 0 }}>{guide.overview}</p>}
              {(guide.highest_yield?.length ?? 0) > 0 && <><b>🔥 {tr("أعلى الفصول احتمالًا في الامتحان", "Highest-yield chapters")}</b><ul style={{ margin: 0, paddingInlineStart: 20 }}>{guide.highest_yield!.map((h, i) => <li key={i} className="small">{h}</li>)}</ul></>}
            </div>
          )}
          {guide.study_order.length > 0 && (
            <div className="card stack" style={{ gap: 6 }}>
              <b>🎯 {tr("ذاكر بالترتيب ده", "Study in this order")}</b>
              <ol style={{ margin: 0, paddingInlineStart: 20 }}>{guide.study_order.map((s, i) => <li key={i} className="small">{s}</li>)}</ol>
            </div>
          )}
          {cloud && guide.id && guide.pages && <BookEditions key={guide.id} guide={guide} busy={busy || !!pending}
            start={file => runWhole(file, guide.id)} open={async id => {
              const version = await bookJob(id);
              if (!version.book) throw new Error("unavailable");
              setGuide({ ...version.book, id });
            }} />}
          {guide.id && <ReadingListEditor key={guide.id} guide={guide} bookId={guide.id} />}
          <ChapterReader onAsk={onAsk} resumeReading={resumeReading && guide.id === jobId} key={guide.id ?? guide.title} guide={guide} storageId={guide.id} onAttempt={cloud && guide.pages ? onAttempt : undefined} />
          {guide.unclear.length > 0 && <div className="banner small">{tr("أجزاء مش واضحة: ", "Unclear: ")}{guide.unclear.join(" · ")}</div>}
        </section>
      )}
    </div>
  );
}

function ChapterReader({ guide, storageId, onAttempt, resumeReading, onAsk }: { onAsk?: (seed: string) => void; resumeReading?: boolean; onAttempt?: (id: string) => void; guide: BookGuide; storageId?: string }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => lang === "ar" ? ar : en;
  const key = storageId ? "tawaqqa.book.reading.v1:" + storageId : "";
  const [bookmark, setBookmark] = useState(() => readBookmark(storageId));
  const initialBookmark = useRef(resumeReading ? bookmark : null);
  const [bookmarkError, setBookmarkError] = useState(false);
  useEffect(() => {
    const mark = initialBookmark.current;
    if (!mark || !guide.chapters[mark.chapter]) return;
    const same = chapterPassages(guide.chapters[mark.chapter])[mark.passage] === mark.quote;
    const id = same ? "book-passage-" + mark.chapter + "-" + mark.passage : "book-chapter-" + mark.chapter;
    const frame = requestAnimationFrame(() => document.getElementById(id)?.focus());
    return () => cancelAnimationFrame(frame);
  }, [guide]);
  function persistBookmark(value: ReadingBookmark | null) {
    if (!storageId) return;
    try {
      if (value) localStorage.setItem(bookmarkKey(storageId), JSON.stringify(value));
      else localStorage.removeItem(bookmarkKey(storageId));
      setBookmark(value); setBookmarkError(false);
    } catch { setBookmarkError(true); }
  }
  const [progress, setProgress] = useState<{ open: number | null; read: number[] }>(() => {
    const target = initialBookmark.current?.chapter;
    const resume = target !== undefined && !!guide.chapters[target];
    try {
      const saved = key && JSON.parse(localStorage.getItem(key) ?? "null");
      if (saved && Array.isArray(saved.read)) {
        const valid = (number: unknown) => Number.isInteger(number) && Number(number) >= 0 && Number(number) < guide.chapters.length;
        return { open: resume ? target : valid(saved.open) ? saved.open : null, read: saved.read.filter(valid) };
      }
    } catch { /* Start at the first chapter when local storage is unavailable. */ }
    return { open: resume ? target : 0, read: [] };
  });
  const { open, read } = progress;
  const [search, setSearch] = useState("");
  const [unread, setUnread] = useState(false);
  useEffect(() => {
    try { if (key) localStorage.setItem(key, JSON.stringify(progress)); } catch { /* Session progress still works. */ }
  }, [key, progress]);
  const select = (index: number | null) => setProgress((previous) => ({ ...previous, open: index }));
  const mark = (index: number) => setProgress((previous) => ({
    ...previous, read: previous.read.includes(index) ? previous.read.filter((id) => id !== index) : [...previous.read, index]
  }));
  const [mode, setMode] = useState<"full" | "quick">("full");
  const [draft, setDraft] = useState<BookCard | null>(null);
  const [selectionError, setSelectionError] = useState(false);
  const [quizBusy, setQuizBusy] = useState(false);
  const [quizError, setQuizError] = useState("");
  const [system, setSystem] = useState<ActiveLearnAttempt["meta"]["system"] | "">("");
  const [workspace, setWorkspace] = useState(false);
  const [sourcePanel, setSourcePanel] = useState(false);
  const [returnStack, setReturnStack] = useState<number[]>([]);
  const definitions = open === null ? [] : earlierDefinitions(guide.chapters, open);
  const matches = searchChapters(guide.chapters, search).filter(({ index }) => !unread || !read.includes(index));
  const jump = (index: number) => {
    setSearch(""); setUnread(false); select(index);
    requestAnimationFrame(() => document.getElementById("book-chapter-" + index)?.focus());
  };
  return <>
    {returnStack.length > 0 && <button className="btn" onClick={() => {
      jump(returnStack[returnStack.length - 1]); setReturnStack(returnStack.slice(0,-1));
    }}>{tr("ارجع للفصل اللي كنت بتراجعه", "Return to the chapter you were reviewing")}</button>}
    <section className="card stack no-print">
      <h3>{tr("فهرس المراجعة", "Reading index")}</h3>
      <label className="field">{tr("دور على عنوان أو مصطلح في الكتاب", "Find a chapter or term in the book")}
        <input className="input" type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
      </label>
      <label className="field">{tr("طريقة القراءة", "Reading mode")}<select className="input" value={mode} onChange={(event) => setMode(event.target.value as typeof mode)}>
        <option value="full">{tr("افهم الفصل", "Understand the chapter")}</option><option value="quick">{tr("راجع النقط والمصطلحات", "Review key points and terms")}</option>
      </select></label>
      <label><input type="checkbox" checked={unread} onChange={(event) => setUnread(event.target.checked)} /> {tr("الفصول الباقية فقط", "Remaining chapters only")}</label>
      <p aria-live="polite">{tr(`راجعت ${read.length} من ${guide.chapters.length} فصول · المعروض ${matches.length}`, `Reviewed ${read.length}/${guide.chapters.length} chapters · ${matches.length} shown`)}</p>
      {!matches.length && search.trim() && <p>{tr("مفيش مقطع مطابق في الفصول المعروضة.", "No matching passage in the chapters shown.")}</p>}
      {!matches.length && <button className="btn" onClick={() => { setSearch(""); setUnread(false); }}>{tr("اعرض الفهرس كله", "Show all chapters")}</button>}
    </section>
          <BookCards guide={guide} bookKey={key ? key + ":cards" : ""} draft={draft} setDraft={setDraft} open={jump} />
          {selectionError && <p role="status">{tr("ظلّل عبارة من نص الفصل الأول، وبعدين اضغط زر البطاقة.", "First select a passage in this chapter, then create the card.")}</p>}
          {matches.map(({chapter: c, index: i, snippet}) => (
            <article key={i} className="card stack book-ch">
              <button id={"book-chapter-" + i} className="book-ch-head" onClick={() => select(open === i ? null : i)} aria-expanded={open === i}>
                <b>{c.title} {read.includes(i) && <span className="pill">{tr("راجعته", "Reviewed")}</span>}</b>
                <span className="muted tiny">{c.pages}{c.linked_topics.length ? ` · 🎯 ${c.linked_topics.join("، ")}` : ""}</span>
              </button>
              {snippet && <p className="small">{tr("مطابقة من الفصل", "Matching passage")} · {snippet}</p>}
              {open === i && (
                <div className="stack">
                  {onAsk && <button className="btn primary no-print" onClick={() => onAsk(explainSeed(c))}>💡 {tr("اشرحلي الفصل ده خطوة خطوة", "Explain this chapter step by step")}</button>}
                  <button className="btn no-print" aria-pressed={workspace} onClick={() => { setWorkspace(!workspace); setSourcePanel(false); }}>{workspace ? tr("اقفل مساحة الحل", "Close workspace") : tr("افتح مساحة الحل", "Open answer workspace")}</button>
                  {workspace && <button className="btn chapter-panel-switch" onClick={() => setSourcePanel(!sourcePanel)}>{sourcePanel ? tr("ارجع للحل", "Back to my work") : tr("افتح نص الفصل", "Show chapter source")}</button>}
                  <div className={workspace ? "chapter-split" : ""} data-panel={sourcePanel ? "source" : "work"}>
                  <div className="chapter-source stack" style={{ gap: 10 }}>
                  {storageId && <PassageBookmark key={i} chapter={c} index={i} saved={bookmark?.chapter === i ? bookmark : null} save={persistBookmark} />}
                  {bookmarkError && <p role="alert">{tr("تعذّر حفظ علامة القراءة على الجهاز.", "Could not save this bookmark on the device.")}</p>}
                  {mode === "full" && <p id={`book-passage-${i}-1`} tabIndex={-1} className="small">{c.summary}</p>}
                  <button type="button" className="btn no-print" aria-pressed={read.includes(i)} onClick={() => mark(i)}>
                    {read.includes(i) ? tr("رجّع الفصل للمراجعة", "Return to reading list") : tr("علّم الفصل كمُراجَع", "Mark chapter reviewed")}
                  </button>
                  {c.key_points.length > 0 && <ul className="small" style={{ margin: 0, paddingInlineStart: 20 }}>{c.key_points.map((k, j) => <li key={j} id={`book-passage-${i}-${j + 2}`} tabIndex={-1}>{k}</li>)}</ul>}
                  {c.terms.length > 0 && (
                    <div className="stack" style={{ gap: 4 }}>
                      <b className="small">{tr("مصطلحات", "Terms")}</b>
                      {c.terms.map((t, j) => <span key={j} id={`book-passage-${i}-${c.key_points.length + 2 + j}`} tabIndex={-1} className="small"><b>{t.term}:</b> {t.meaning}</span>)}
                    </div>
                  )}
                  <button className="btn no-print" type="button" onMouseDown={(event) => event.preventDefault()} onClick={(event) => {
                    const selection = window.getSelection();
                    const quote = selection?.toString().trim() ?? "";
                    const valid = quote.length >= 2 && quote.length <= 2000 && event.currentTarget.closest("article")?.contains(selection?.anchorNode ?? null)
                      && chapterPassages(c).some((text) => text.includes(quote));
                    setSelectionError(!valid);
                    if (valid) setDraft({ id: crypto.randomUUID(), chapter: i, pages: c.pages, quote, question: "", answer: quote });
                  }}>{tr("اعمل بطاقة من العبارة المظلّلة", "Create a card from selected text")}</button>
                  {mode === "full" && c.likely_questions.length > 0 && (
                    <div className="stack" style={{ gap: 4 }}>
                      <b className="small">❓ {tr("أسئلة متوقعة", "Likely questions")}</b>
                      {c.likely_questions.map((q, j) => <span key={j} className="small">• {q.question} <span className="muted">({q.why})</span></span>)}
                    </div>
                  )}
                  {onAttempt && storageId && c.terms.length > 0 && <details className="stack no-print"><summary>{tr("اختبرني في مصطلحات الفصل", "Test me on this chapter’s terms")}</summary>
                    <p>{tr("الأسئلة من تعريفات النسخة دي. محاولتك هتتحفظ باسم الفصل في الرئيسية.", "Questions use definitions from this edition. Your attempt appears on Home under the chapter title.")}</p>
                    <label>{tr("مرحلتك", "Your study system")}<select className="input" value={system} onChange={e => setSystem(e.target.value as typeof system)}>
                      <option value="">{tr("اختار المرحلة", "Choose your system")}</option>{(["university","thanaweya","azhar","bac"] as const).map((v,j) => <option value={v} key={v}>{lang === "ar" ? ["جامعة","ثانوية عامة","أزهر","بكالوريا"][j] : ["University","Secondary","Al-Azhar","Baccalaureate"][j]}</option>)}
                    </select></label>
                    <button className="btn primary" disabled={quizBusy || !system} onClick={async () => {
                      if (!system) return;
                      setQuizBusy(true); setQuizError("");
                      try { const attempt = await startChapterQuiz(storageId, i, system); onAttempt(attempt.id); }
                      catch (e) { setQuizError(e instanceof ApiError && e.code === "insufficient_terms" ? tr("مفيش تعريفات مميزة كفاية لعمل سؤال موثّق.", "There are too few distinct definitions for a grounded question.") : tr("تعذّر بدء الاختبار. راجع الاتصال.", "Could not start the quiz. Check your connection.")); }
                      finally { setQuizBusy(false); }
                    }}>{tr("ابدأ اختبار الفصل", "Start chapter quiz")}</button>
                    {quizError && <p role="alert">{quizError}</p>}
                  </details>}
                  {definitions.length > 0 && <details><summary>{tr("مصطلحات اتشرحت في فصول سابقة", "Terms defined in earlier chapters")}</summary>
                    <p className="small">{tr("الربط مقترح من تطابق المصطلح. راجع تعريفه في الفصل المشار إليه.", "Suggested by matching terms. Check the definition in the cited chapter.")}</p>
                    {definitions.map((d,j) => <div key={j}><p><b>{d.term}</b> · {d.meaning}</p><button className="btn" onClick={() => {
                      setReturnStack([...returnStack, i]); setSourcePanel(true); jump(d.prior);
                    }}>{d.title} · {d.pages}</button></div>)}
                  </details>}
                  </div>
                  {workspace && <ChapterWorkspace key={i} pages={c.pages} bookKey={key && key + ":work:" + i}
                    initialMode={c.likely_questions.some(q => q.type === "problem") ? "steps" : "text"} />}
                  </div>
                </div>
              )}
            </article>
          ))}
  </>;
}

function PassageBookmark({ chapter, index, saved, save }: {
  chapter: BookGuide["chapters"][number]; index: number; saved: ReadingBookmark | null; save: (value: ReadingBookmark | null) => void;
}) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => lang === "ar" ? ar : en;
  const passages = chapterPassages(chapter);
  const [position, setPosition] = useState(saved?.passage ?? 1);
  const [note, setNote] = useState(saved?.note ?? "");
  const unchanged = saved && passages[saved.passage] === saved.quote;
  return <details className="stack no-print"><summary>{saved ? tr("علامة القراءة المحفوظة", "Saved reading bookmark") : tr("احفظ موضع القراءة", "Bookmark your reading position")}</summary>
    {saved && <p>{unchanged ? saved.note || saved.quote : tr("النص اتغيّر. راجع اختيار المقطع.", "This passage changed. Review the selection.")}</p>}
    <label className="field">{tr("المقطع اللي هترجع له", "Passage to resume")}
      <select className="input" value={position} onChange={e => setPosition(Number(e.target.value))}>
        {passages.map((p,j) => j > 0 && p && <option key={j} value={j}>{p.slice(0,120)}</option>)}
      </select></label>
    <label className="field">{tr("هتكمّل إيه؟", "What will you work on next?")}
      <input className="input" value={note} maxLength={240} onChange={e => setNote(e.target.value)} /></label>
    <button className="btn" disabled={!position || !passages[position]} onClick={() => save({ chapter: index, title: chapter.title, pages: chapter.pages, passage: position, quote: passages[position], note: note.trim(), updated: new Date().toISOString() })}>{tr("احفظ العلامة على الجهاز", "Save bookmark on this device")}</button>
    {saved && <button className="link-btn" onClick={() => { save(null); setNote(""); }}>{tr("امسح العلامة", "Remove bookmark")}</button>}
  </details>;
}

/** What «💡 اشرحلي الفصل ده خطوة خطوة» sends to «اسأل»: the chapter's own notes, so the answer stays on the book. */
export function explainSeed(c: { title: string; pages?: string; summary: string; key_points: string[] }): string {
  const points = c.key_points.slice(0, 12).map((p) => `- ${p}`).join("\n");
  return `اشرحلي الفصل ده خطوة خطوة بالمصري، جزء جزء وبمثال لكل جزء، ومن غير ما تزوّد معلومات مش موجودة فيه. وبعد كل جزء اسألني سؤال صغير أتأكد إني فهمت.\n\nالفصل: ${c.title}${c.pages ? ` (ص ${c.pages})` : ""}\n\nالملخص:\n${c.summary}\n\nالنقط المهمة:\n${points}`.slice(0, 3500);
}
