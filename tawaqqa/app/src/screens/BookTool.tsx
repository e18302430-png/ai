import { useRef, useState } from "react";
import { bookFinish, bookJob, bookPart, bookStart, compressImage, modeOf, summarizeBook, ApiError, BOOK_MAX_MB, type BookJob } from "../lib/api";
import { cloud } from "../lib/supabase";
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
export function BookTool({ item, onChange, onUpgrade, onBack }: { item?: SavedAnalysis; onChange?: (a: SavedAnalysis) => void; onUpgrade?: () => void; onBack?: () => void }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [guide, setGuide] = useState<(BookGuide & { id?: string }) | null>(item?.extras?.books?.[0] ?? null);
  const [open, setOpen] = useState<number | null>(0);
  const [prog, setProg] = useState<{ done: number; total: number; pages: number } | null>(null);
  const [pending, setPending] = useState<{ id: string; name: string } | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(JOB_KEY) || "null");
    } catch {
      return null;
    }
  });
  const pick = useRef<HTMLInputElement>(null);
  const cam = useRef<HTMLInputElement>(null);

  const add = async (list: FileList | null) => {
    if (!list) return;
    const ready = await Promise.all(Array.from(list).slice(0, 20 - files.length).map((f) => compressImage(f, 2000, 0.82)));
    setFiles((x) => [...x, ...ready].slice(0, 20));
  };

  const saveGuide = (g: BookGuide) => {
    setGuide(g);
    setFiles([]);
    setOpen(0);
    if (item && onChange) onChange({ ...item, extras: { ...(item.extras ?? {}), books: [{ ...g, id: crypto.randomUUID(), created_at: new Date().toISOString() }, ...(item.extras?.books ?? [])].slice(0, 10) } });
  };

  /** Runs (or resumes) a whole-book job part by part, then merges. */
  async function drive(job: BookJob) {
    const total = job.parts.length;
    let done = job.parts.filter((p) => p.status === "done").length;
    setProg({ done, total, pages: job.pages });
    for (let i = 0; i < total; i++) {
      if (job.parts[i].status === "done") continue;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          await bookPart(job.id, i);
          done++;
          setProg({ done, total, pages: job.pages });
          break;
        } catch (e) {
          const code = e instanceof ApiError ? e.code : "";
          if (code === "not_found") throw e;
          if (attempt === 1) break; // skip this part; the merge lists it as unreadable
          await new Promise((r) => setTimeout(r, code === "rate_limited" ? 20000 : 4000));
        }
      }
    }
    const g = await bookFinish(job.id);
    try {
      localStorage.removeItem(JOB_KEY);
    } catch {
      /* ignore */
    }
    setPending(null);
    saveGuide(g);
  }

  async function runWhole(file: File) {
    if (file.size > BOOK_MAX_MB * 1024 * 1024) return setErr(tr(`الكتاب أكبر من ${BOOK_MAX_MB} ميجا. اضغطه (مثلًا من موقع ilovepdf) أو قسّمه نصّين.`, `The book is over ${BOOK_MAX_MB} MB — compress or split it.`));
    setBusy(true);
    setErr(null);
    try {
      const job = await bookStart(file, modeOf(item?.result, lang), item ? item.result.topics.map((t) => t.name) : [], item?.result.id);
      const p = { id: job.id, name: file.name };
      try {
        localStorage.setItem(JOB_KEY, JSON.stringify(p));
      } catch {
        /* ignore */
      }
      setPending(p);
      await drive(job);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      setErr(code === "quota_exceeded" ? "__paywall" : code === "unreadable" ? tr("مقدرناش نفتح الـ PDF ده. لو متقفل بباسورد، افتحه واحفظه نسخة جديدة.", "Couldn't open this PDF.") : tr("حصلت مشكلة — تقدر تكمّل من مكان ما وقفت.", "Something went wrong — you can resume."));
    } finally {
      setBusy(false);
      setProg(null);
    }
  }

  async function resume() {
    if (!pending) return;
    setBusy(true);
    setErr(null);
    try {
      await drive(await bookJob(pending.id));
    } catch {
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
      setErr(code === "quota_exceeded" ? "__paywall" : code === "too_large" ? tr("الملفات كبيرة — ارفع الكتاب فصل فصل.", "Too large — upload chapter by chapter.") : tr("مقدرناش نقرأ الكتاب، جرّب صور أوضح أو PDF.", "Couldn't read the book."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      {onBack && <button className="link-btn" style={{ justifySelf: "start" }} onClick={onBack}>{tr("← الأدوات", "← Tools")}</button>}
      <section className="card stack">
        <h3>📘 {tr("لخّص كتابك", "Summarise your book")}</h3>
        <p className="muted small">
          {tr("ارفع الكتاب المقرر عليك إنت (PDF) أو صوّر الفصول — مش محتاج نكون عندنا كل الكتب. هنطلعلك خريطة الفصول، ملخص كل فصل، المصطلحات، والأسئلة المتوقعة", "Upload the book assigned to YOU (PDF) or photograph the chapters. You get a chapter map, summaries, key terms and likely questions")}
          {item ? tr(" — ومربوطة بخريطة توقّع المادة عشان تعرف أنهي فصل أهم.", " — linked to this subject's prediction map.") : "."}
          {" "}{cloud ? tr(`📚 ارفع الكتاب كله PDF واحد (لحد ${BOOK_MAX_MB} ميجا) — هنقسّمه ونحلله جزء جزء ونجمعه في خريطة واحدة، وتقدر تقفل التطبيق وتكمّل بعدين.`, `📚 Upload the WHOLE book as one PDF (up to ${BOOK_MAX_MB} MB) — we split, analyse and merge it; you can close the app and resume.`) : tr("الكتاب الكبير؟ ارفعه فصل فصل.", "Big book? Upload it chapter by chapter.")}
        </p>
        <div className="row">
          <button className="btn" style={{ flex: 1 }} onClick={() => pick.current?.click()}>{tr("ارفع PDF أو صور", "Upload PDF / photos")}</button>
          <button className="btn" style={{ flex: 1 }} onClick={() => cam.current?.click()}>{tr("صوّر صفحة", "Snap a page")}</button>
        </div>
        <input ref={pick} type="file" accept="application/pdf,image/*" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
        <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
        {files.length > 0 && <span className="small">{tr(`${files.length} ملف جاهز`, `${files.length} file(s) ready`)} · <button className="link-btn muted-link" onClick={() => setFiles([])}>{tr("امسح", "Clear")}</button></span>}
        {pending && !busy && <div className="banner small row between wrap" style={{ gap: 8 }}><span>📘 {tr(`كتاب «${pending.name}» لسه ما خلصش`, `“${pending.name}” isn't finished`)}</span><button className="btn" onClick={resume}>{tr("كمّل من مكان ما وقفت", "Resume")}</button></div>}
        {prog && (
          <div className="stack" style={{ gap: 6 }}>
            <b className="small">{tr(`بنقرأ الكتاب: جزء ${Math.min(prog.done + 1, prog.total)} من ${prog.total} · ${prog.pages} صفحة`, `Reading part ${Math.min(prog.done + 1, prog.total)} of ${prog.total} · ${prog.pages} pages`)}</b>
            <div className="bar" style={{ height: 10, borderRadius: 999, background: "var(--sunk)", overflow: "hidden" }}><i style={{ display: "block", height: "100%", width: `${Math.round(((prog.done + 0.35) / prog.total) * 100)}%`, background: "var(--brand)", transition: "width .6s" }} /></div>
            <span className="tiny muted">{tr("كل جزء بياخد حوالي دقيقة. لو قفلت التطبيق، ارجع هنا ودوس «كمّل».", "About a minute per part. Close the app any time and resume here.")}</span>
          </div>
        )}
        <button className="btn primary" disabled={!files.length || busy} onClick={run}>{busy ? tr("بنقرأ الكتاب… (ممكن ياخد دقيقتين)", "Reading the book… (up to 2 min)") : tr("لخّص", "Summarise")}</button>
        {err === "__paywall" ? (
          <Paywall compact headline={tr("استخدمت تلخيص الكتاب المجاني", "You've used the free book summary")} value={tr("المشتركين بيلخّصوا 15 كتاب أو فصل في الترم.", "Subscribers get 15 book/chapter summaries per term.")} cta={tr("لخّص كل كتبك", "Summarise all your books")} onUpgrade={onUpgrade} />
        ) : err ? <div className="error">{err}</div> : null}
      </section>

      {guide && (
        <section className="stack print-area">
          <div className="row between wrap">
            <h3>{guide.title}</h3>
            <button className="btn no-print" onClick={() => window.print()}>{tr("اطبع / PDF", "Print / PDF")}</button>
          </div>
          {(guide.overview || (guide.highest_yield?.length ?? 0) > 0) && (
            <div className="card stack" style={{ gap: 6, borderColor: "var(--hl)" }}>
              {guide.pages ? <span className="pill" style={{ justifySelf: "start" }}>📚 {tr(`الكتاب كامل · ${guide.pages} صفحة · ${guide.chapters.length} فصل`, `Whole book · ${guide.pages} pages · ${guide.chapters.length} chapters`)}</span> : null}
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
          {guide.chapters.map((c, i) => (
            <article key={i} className="card stack book-ch">
              <button className="book-ch-head" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
                <b>{c.title}</b>
                <span className="muted tiny">{c.pages}{c.linked_topics.length ? ` · 🎯 ${c.linked_topics.join("، ")}` : ""}</span>
              </button>
              {open === i && (
                <div className="stack" style={{ gap: 10 }}>
                  <p className="small">{c.summary}</p>
                  {c.key_points.length > 0 && <ul className="small" style={{ margin: 0, paddingInlineStart: 20 }}>{c.key_points.map((k, j) => <li key={j}>{k}</li>)}</ul>}
                  {c.terms.length > 0 && (
                    <div className="stack" style={{ gap: 4 }}>
                      <b className="small">{tr("مصطلحات", "Terms")}</b>
                      {c.terms.map((t, j) => <span key={j} className="small"><b>{t.term}:</b> {t.meaning}</span>)}
                    </div>
                  )}
                  {c.likely_questions.length > 0 && (
                    <div className="stack" style={{ gap: 4 }}>
                      <b className="small">❓ {tr("أسئلة متوقعة", "Likely questions")}</b>
                      {c.likely_questions.map((q, j) => <span key={j} className="small">• {q.question} <span className="muted">({q.why})</span></span>)}
                    </div>
                  )}
                </div>
              )}
            </article>
          ))}
          {guide.unclear.length > 0 && <div className="banner small">{tr("أجزاء مش واضحة: ", "Unclear: ")}{guide.unclear.join(" · ")}</div>}
        </section>
      )}
    </div>
  );
}
