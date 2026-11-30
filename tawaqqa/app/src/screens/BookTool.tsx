import { useRef, useState } from "react";
import { compressImage, modeOf, summarizeBook, ApiError } from "../lib/api";
import type { BookGuide, SavedAnalysis } from "../lib/types";
import { Paywall } from "../ui/Paywall";
import { useT } from "../ui/context";

/**
 * «لخّص كتابك» — the student uploads THEIR OWN book (the one their professor or school
 * assigned): a PDF, or photos of the chapters. We return a chapter map, summaries, key terms,
 * and the questions most likely to be asked — linked to the subject's prediction map.
 * Large books go chapter by chapter (each upload ≤ 20 files / ~22 MB).
 */
export function BookTool({ item, onChange, onUpgrade, onBack }: { item?: SavedAnalysis; onChange?: (a: SavedAnalysis) => void; onUpgrade?: () => void; onBack?: () => void }) {
  const { lang } = useT();
  const tr = (a: string, e: string) => (lang === "ar" ? a : e);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [guide, setGuide] = useState<(BookGuide & { id?: string }) | null>(item?.extras?.books?.[0] ?? null);
  const [open, setOpen] = useState<number | null>(0);
  const pick = useRef<HTMLInputElement>(null);
  const cam = useRef<HTMLInputElement>(null);

  const add = async (list: FileList | null) => {
    if (!list) return;
    const ready = await Promise.all(Array.from(list).slice(0, 20 - files.length).map((f) => compressImage(f, 2000, 0.82)));
    setFiles((x) => [...x, ...ready].slice(0, 20));
  };

  async function run() {
    setBusy(true);
    setErr(null);
    try {
      const topicNames = item ? item.result.topics.map((t) => t.name) : [];
      const g = await summarizeBook(files, modeOf(item?.result, lang), topicNames);
      setGuide(g);
      setFiles([]);
      setOpen(0);
      if (item && onChange) onChange({ ...item, extras: { ...(item.extras ?? {}), books: [{ ...g, id: crypto.randomUUID(), created_at: new Date().toISOString() }, ...(item.extras?.books ?? [])].slice(0, 10) } });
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
          {" "}{tr("الكتاب الكبير؟ ارفعه فصل فصل.", "Big book? Upload it chapter by chapter.")}
        </p>
        <div className="row">
          <button className="btn" style={{ flex: 1 }} onClick={() => pick.current?.click()}>{tr("ارفع PDF أو صور", "Upload PDF / photos")}</button>
          <button className="btn" style={{ flex: 1 }} onClick={() => cam.current?.click()}>{tr("صوّر صفحة", "Snap a page")}</button>
        </div>
        <input ref={pick} type="file" accept="application/pdf,image/*" multiple hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
        <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
        {files.length > 0 && <span className="small">{tr(`${files.length} ملف جاهز`, `${files.length} file(s) ready`)} · <button className="link-btn muted-link" onClick={() => setFiles([])}>{tr("امسح", "Clear")}</button></span>}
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
