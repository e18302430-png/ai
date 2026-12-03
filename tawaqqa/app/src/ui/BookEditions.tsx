import { useEffect, useState } from "react";
import { BOOK_MAX_MB } from "../lib/api";
import type { BookGuide } from "../lib/types";
import { useT } from "./context";

async function correctPage(original: File, image: File, number: number, expectedHash: string) {
  const bytes = await original.arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  if (Array.from(digest, b => b.toString(16).padStart(2, "0")).join("") !== expectedHash) throw new Error("wrong_original");
  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.load(bytes);
  const imageBytes = await image.arrayBuffer();
  const photo = image.type === "image/png" ? await doc.embedPng(imageBytes) : await doc.embedJpg(imageBytes);
  const old = doc.getPage(number - 1);
  const box = old.getSize();
  const sideways = Math.abs(old.getRotation().angle) % 180 === 90;
  const page = doc.insertPage(number - 1, sideways ? [box.height, box.width] : [box.width, box.height]);
  const { width, height } = photo.scaleToFit(page.getWidth(), page.getHeight());
  page.drawImage(photo, { x: (page.getWidth() - width) / 2, y: (page.getHeight() - height) / 2, width, height });
  doc.removePage(number);
  return new File([new Uint8Array(await doc.save()).buffer], original.name.replace(/\.pdf$/i, "") + "-rev.pdf", { type: "application/pdf" });
}

export function BookEditions({ guide, busy, start, open }: {
  guide: BookGuide; busy: boolean; start: (file: File) => Promise<void>; open: (id: string) => Promise<void>;
}) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => lang === "ar" ? ar : en;
  const [mode, setMode] = useState<"edition" | "page">("edition");
  const [pdf, setPdf] = useState<File>();
  const [photo, setPhoto] = useState<File>();
  const [page, setPage] = useState("");
  const [ready, setReady] = useState<File>();
  const [url, setUrl] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState("");
  const n = Number(page);
  const valid = pdf && pdf.size <= BOOK_MAX_MB * 1024 ** 2 && (mode === "edition" ||
    (guide.sourceHash && photo && photo.size <= 20 * 1024 ** 2 && Number.isInteger(n) && n >= 1 && n <= (guide.pages ?? 0)));
  useEffect(() => {
    if (!ready) { setUrl(""); return; }
    const link = URL.createObjectURL(ready);
    setUrl(link);
    return () => URL.revokeObjectURL(link);
  }, [ready]);
  async function prepare() {
    if (!valid || !pdf) return;
    setWorking(true); setError("");
    try {
      const version = mode === "edition" ? pdf : await correctPage(pdf, photo!, n, guide.sourceHash!);
      if (version.size > BOOK_MAX_MB * 1024 ** 2) throw new Error("too_large");
      setReady(version);
    } catch (e) {
      setError(e instanceof Error && e.message === "wrong_original" ? tr("اختار نفس ملف PDF اللي اتحلّل للنسخة دي.", "Select the exact PDF used for this edition.")
        : tr("راجع نوع الصورة وحجم الملف، وافتح قفل الـPDF لو عليه كلمة مرور.", "Check the image format and file size, and unlock the PDF if it has a password."));
    } finally { setWorking(false); }
  }
  const diff = guide.changes;
  return <details className="card stack no-print"><summary>{tr("نسخ الكتاب وتصحيح الصفحات", "Book editions and page corrections")}</summary>
    {guide.parentId && <section>
      <button className="btn" disabled={busy || working} onClick={async () => {
        setWorking(true);
        try { await open(guide.parentId!); } catch { setError(tr("تعذّر فتح النسخة السابقة.", "Could not open the previous edition.")); } finally { setWorking(false); }
      }}>{tr("افتح مرجع النسخة السابقة", "Open the previous edition")}</button>
      {!!guide.relocated?.length && <details><summary>{tr("عناوين تغيّر مرجع صفحاتها", "Chapter headings with updated page references")}</summary>
        <ul>{guide.relocated.map(c => <li key={c.title} dir="auto">{c.title} · {tr("من", "from")} {c.from} {tr("إلى", "to")} {c.to}</li>)}</ul>
      </details>}
      {diff ? <details><summary>{tr("مقارنة صفحات النسختين", "Compare edition pages")}</summary>
        <p>{tr("صفحات جديدة أو متغيّرة", "New or changed pages")} · {diff.changed.join("، ") || "—"}</p>
        <p>{tr("صفحات انتقلت من موضعها", "Relocated pages")} · {diff.moved.map(p => tr(`من ${p.from} إلى ${p.to}`, `${p.from} to ${p.to}`)).join("، ") || "—"}</p>
        <p>{tr("صفحات قديمة اتحذفت أو اتبدّلت", "Previous pages removed or replaced")} · {diff.removed.join("، ") || "—"}</p>
      </details> : <p>{tr("بصمات الصفحات غير مكتملة للمقارنة. النسخة دي اتحلّلت من ملفها.", "Page fingerprints were unavailable. This edition was analysed from its own file.")}</p>}
    </section>}
    <fieldset className="stack" disabled={busy || working || !!ready}>
      <label className="field">{tr("نوع التعديل", "Revision type")}<select className="input" value={mode} onChange={e => { setMode(e.target.value as typeof mode); setError(""); }}>
        <option value="edition">{tr("قارن إصدار PDF جديد", "Compare a new PDF edition")}</option>
        {guide.sourceHash && <option value="page">{tr("استبدل صفحة بصورة", "Replace a page with a photo")}</option>}
      </select></label>
      <label className="field">{mode === "page" ? tr("ملف النسخة الأصلية", "Original PDF") : tr("ملف الإصدار الجديد", "New edition PDF")}
        <input type="file" accept="application/pdf" onChange={e => setPdf(e.target.files?.[0])} /></label>
      {mode === "page" && <>
        <label>{tr("رقم الصفحة في الملف", "PDF page number")} <input type="number" min="1" max={guide.pages} value={page} onChange={e => setPage(e.target.value)} /></label>
        <label>{tr("صورة الصفحة المصحّحة (JPG أو PNG، لحد ٢٠ ميجا)", "Corrected page (JPG or PNG, up to 20 MB)")} <input type="file" accept="image/jpeg,image/png" onChange={e => setPhoto(e.target.files?.[0])} /></label>
      </>}
      <button className="btn" disabled={!valid} onClick={prepare}>{tr("راجع النسخة", "Review edition")}</button>
    </fieldset>
    {ready && <section className="stack"><b dir="auto">{ready.name}</b>
      {url && <a href={url} download={ready.name}>{tr("نزّل نسخة المراجعة", "Download review copy")}</a>}
      <p>{tr("إنشاء النسخة بيستخدم تحليل كتاب من رصيدك. هتقدر تفتح الإصدار القديم من سجل النسخة.", "Creating an edition uses one book credit. You can reopen its predecessor from edition history.")}</p>
      <button className="btn primary" disabled={busy || working} onClick={() => start(ready)}>{tr("أكّد إنشاء النسخة", "Confirm new edition")}</button>
      <button className="btn" disabled={busy || working} onClick={() => setReady(undefined)}>{tr("ارجع للتعديل", "Back to edit")}</button>
    </section>}
    {error && <p role="alert">{error}</p>}
  </details>;
}
