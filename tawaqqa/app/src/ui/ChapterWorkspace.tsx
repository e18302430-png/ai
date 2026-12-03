import { useEffect, useState } from "react";
import { useT } from "./context";

type Draft = { mode: "text" | "steps" | "table"; text: string; steps: string[]; rows: { label: string; value: string }[] };
const empty = (): Draft => ({ mode: "text", text: "", steps: [""], rows: [{ label: "", value: "" }] });
function loadDraft(key: string, initial: Draft["mode"]): Draft {
  try {
    const value = key && JSON.parse(localStorage.getItem(key) ?? "null");
    if (value && ["text","steps","table"].includes(value.mode) && typeof value.text === "string"
      && Array.isArray(value.steps) && value.steps.every((s: unknown) => typeof s === "string")
      && Array.isArray(value.rows) && value.rows.every((r: Draft["rows"][number]) => r && typeof r.label === "string" && typeof r.value === "string")) return value;
  } catch { /* Device storage may be unavailable. */ }
  return { ...empty(), mode: initial };
}

export function ChapterWorkspace({ bookKey, initialMode, pages }: { bookKey: string; initialMode: Draft["mode"]; pages: string }) {
  const { lang } = useT();
  const tr = (ar: string, en: string) => lang === "ar" ? ar : en;
  const [draft, setDraft] = useState(() => loadDraft(bookKey, initialMode));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    try { if (bookKey) localStorage.setItem(bookKey, JSON.stringify(draft)); setFailed(false); }
    catch { setFailed(true); }
  }, [bookKey, draft]);
  return <aside className="chapter-workspace stack no-print" aria-label={tr("مساحة الحل", "Answer workspace")}>
    <h4>{tr("حلّك جنب الفصل", "Your work beside the source")}</h4>
    <small>{tr("مرجع الفصل", "Chapter reference")} · {pages}</small>
    <label className="field">{tr("طريقة الحل", "Answer format")}
      <select className="input" value={draft.mode} onChange={e => setDraft({ ...draft, mode: e.target.value as Draft["mode"] })}>
        <option value="text">{tr("نص مع سند", "Written answer with evidence")}</option>
        <option value="steps">{tr("مسألة بخطوات", "Step-by-step solution")}</option>
        <option value="table">{tr("جدول مقارنة", "Comparison table")}</option>
      </select>
    </label>
    {draft.mode === "text" && <label className="field">{tr("اكتب إجابتك والعبارة اللي استندت ليها", "Write your answer and the passage that supports it")}
      <textarea className="input" rows={5} value={draft.text} maxLength={12000} onChange={e => setDraft({ ...draft, text: e.target.value })} /></label>}
    {draft.mode === "steps" && <>
      {draft.steps.map((step, i) => <label className="field" key={i}>{tr("خطوة", "Step")} {i + 1}
        <textarea className="input" rows={2} maxLength={3000} value={step} onChange={e => setDraft({ ...draft, steps: draft.steps.map((s,j) => j === i ? e.target.value : s) })} /></label>)}
      <button className="btn" disabled={draft.steps.length >= 40} onClick={() => setDraft({ ...draft, steps: [...draft.steps, ""] })}>{tr("ضيف خطوة", "Add step")}</button>
    </>}
    {draft.mode === "table" && <>
      <table><thead><tr><th>{tr("العنصر", "Item")}</th><th>{tr("المقارنة", "Comparison")}</th></tr></thead>
        <tbody>{draft.rows.map((row,i) => <tr key={i}>{(["label","value"] as const).map(col => <td key={col}>
          <input className="input" aria-label={(col === "label" ? tr("العنصر", "Item") : tr("المقارنة", "Comparison")) + " " + (i+1)} value={row[col]} maxLength={1000} onChange={e => setDraft({ ...draft, rows: draft.rows.map((r,j) => i === j ? { ...r, [col]: e.target.value } : r) })} />
        </td>)}</tr>)}</tbody></table>
      <button className="btn" disabled={draft.rows.length >= 40} onClick={() => setDraft({ ...draft, rows: [...draft.rows, { label: "", value: "" }] })}>{tr("ضيف صف", "Add row")}</button>
    </>}
    <small role="status">{failed || !bookKey ? tr("الحل متاح في الجلسة دي فقط.", "Work is available for this session only.") : tr("الحل محفوظ على الجهاز مع نسخة الفصل دي.", "Saved on this device with this chapter edition.")}</small>
  </aside>;
}
