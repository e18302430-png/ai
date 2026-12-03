import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import type { BookGuide } from "../lib/types";
import { useT } from "./context";

export function ReadingListEditor({ guide, bookId }: { guide: BookGuide; bookId: string }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => lang === "ar" ? ar : en;
  const [picked, setPicked] = useState<number[]>([]);
  const [links, setLinks] = useState<{ id: string; page_refs: string[] }[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!supabase) return;
    let live = true;
    void supabase.from("reading_lists").select("id,page_refs").eq("book_key", bookId)
      .gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false })
      .then(({ data, error }) => { if (live) { setError(!!error); if (data) setLinks(data); } });
    return () => { live = false; };
  }, [bookId, revision]);
  if (!supabase) return null;
  const refs = guide.chapters.map((chapter) => [chapter.title, chapter.pages].filter(Boolean).join(" · ").slice(0, 160));
  async function change(id?: string) {
    if (!supabase || busy) return;
    setBusy(true);
    try {
      const response = id ? await supabase.from("reading_lists").delete().eq("id", id)
        : await supabase.from("reading_lists").insert({ book_key: bookId, title: guide.title.slice(0, 300), page_refs: picked.map((index) => refs[index]) });
      if (response.error) throw response.error;
      if (!id) setPicked([]);
      setRevision((value) => value + 1);
    } catch { setError(true); } finally { setBusy(false); }
  }
  return <details className="card stack no-print"><summary>{tr("شارك قائمة صفحات للمذاكرة", "Share a reading list")}</summary>
    <p>{tr("اختار الفصول. اللي هيفتح الرابط بعد تسجيل الدخول هيشوف عنوان الكتاب وعناوين الفصول وأرقام صفحاتها لمدة ٧ أيام.", "Choose chapters. Signed-in readers with the link can see the book title and selected chapter references for seven days.")}</p>
    {refs.map((ref, index) => <label key={index} className="check"><input type="checkbox" checked={picked.includes(index)} disabled={busy || (!picked.includes(index) && picked.length >= 100)}
      onChange={(event) => setPicked(event.target.checked ? [...picked, index] : picked.filter((value) => value !== index))} />{ref}</label>)}
    <button className="btn primary" disabled={busy || !picked.length} onClick={() => void change()}>{tr("أنشئ رابط للفصول المختارة", "Create a link for these chapters")}</button>
    {links.map((link) => <div className="stack" key={link.id}>
      <label className="field">{link.page_refs.join("، ")}<input className="input" readOnly dir="ltr" value={location.origin + "/?reading=" + link.id} onFocus={(e) => e.target.select()} /></label>
      <button className="btn" disabled={busy} onClick={() => void change(link.id)}>{tr("اقفل الرابط", "Revoke link")}</button>
    </div>)}
    {error && <p role="alert">{tr("تعذّر تحديث روابط القراءة. جرّب تاني.", "Could not update reading links. Please retry.")}</p>}
  </details>;
}

export function SharedReadingList({ id, back }: { id: string; back: () => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const [entry, setEntry] = useState<{ title: string; page_refs: string[] } | null>();
  useEffect(() => {
    let live = true;
    const load = async () => {
      if (!supabase) { setEntry(null); return; }
      const { data } = await supabase.rpc("open_reading_list", { p_id: id }).maybeSingle();
      if (live) setEntry(data as { title: string; page_refs: string[] } | null);
    };
    void load();
    window.addEventListener("focus", load);
    return () => { live = false; window.removeEventListener("focus", load); };
  }, [id]);
  return <main className="screen stack"><h1>{entry?.title ?? (ar ? "قائمة القراءة" : "Reading list")}</h1>
    {entry ? <ol>{entry.page_refs.map((ref, i) => <li key={i}>{ref}</li>)}</ol> : <p>{entry === undefined ? (ar ? "بنفتح القائمة…" : "Opening list…") : (ar ? "الرابط غير متاح أو انتهت مدته." : "This link is unavailable or has expired.")}</p>}
    <button className="btn" onClick={back}>{ar ? "الرئيسية" : "Home"}</button>
  </main>;
}
