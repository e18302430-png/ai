import { useEffect, useMemo, useRef, useState } from "react";
import { stripMarks } from "../lib/visualText";
import "./chalkboard.css";

/** Turn it off to show «📋 السبورة» answers as the usual visual text again (nothing else depends on it). */
export const BOARD_MODE = true;

/** The first line of every whiteboard answer (the server's board mode writes it). */
export const BOARD_MARK = "📋";
export const isBoard = (text: string) => BOARD_MODE && text.trimStart().startsWith(BOARD_MARK);

export type BoardLine =
  | { kind: "title"; text: string }
  | { kind: "step"; n: number; text: string }
  | { kind: "eq"; tex: string }
  | { kind: "answer"; text: string }
  | { kind: "note"; tone: "tip" | "warn"; text: string }
  | { kind: "ask"; text: string }
  | { kind: "text"; text: string };

const STEP = /^\s*(?:\d{1,2}|[٠-٩]{1,2})\s*[.)\-–:]\s+/;

/** The board answer, line by line (pure; anything it can't read stays a chalk line, nothing is lost). */
export function parseBoard(text: string): BoardLine[] {
  const lines = text.replace(/\r/g, "").split("\n");
  const out: BoardLine[] = [];
  let n = 0;
  for (let i = 0; i < lines.length; i++) {
    let t = lines[i].trim();
    if (!t || /^[-*_]{3,}$/.test(t)) continue;
    if (!out.length && t.startsWith(BOARD_MARK)) continue; // the «📋 السبورة» header line
    // $$ … $$ (one line, or across lines until the closing $$; \[ … \] too)
    const open = t.match(/^(\$\$|\\\[)/);
    if (open) {
      const close = open[1] === "$$" ? "$$" : "\\]";
      let body = t.slice(open[1].length);
      while (!body.trimEnd().endsWith(close) && i + 1 < lines.length) body += "\n" + lines[++i].trim();
      body = body.trimEnd();
      if (body.endsWith(close)) body = body.slice(0, -close.length);
      if (body.trim()) out.push({ kind: "eq", tex: body.trim() });
      continue;
    }
    // A step whose whole content is an equation: «2. $$ R = \frac{V}{I} $$»
    const stepEq = t.match(/^\s*(?:\d{1,2}|[٠-٩]{1,2})\s*[.)\-–:]\s+\$\$(.+)\$\$\s*$/);
    if (stepEq) { out.push({ kind: "eq", tex: stepEq[1].trim() }); continue; }
    if (/^#{1,4}\s+/.test(t)) { out.push({ kind: "title", text: stripMarks(t.replace(/^#{1,4}\s+/, "")) }); continue; }
    const bold = t.match(/^\*\*(.{2,80})\*\*[:：]?$/);
    if (bold && !out.length) { out.push({ kind: "title", text: stripMarks(bold[1]) }); continue; }
    if (/^✅/.test(t)) { out.push({ kind: "answer", text: stripMarks(t.replace(/^✅\s*/, "")) }); continue; }
    if (/^(💡|⭐)/.test(t)) { out.push({ kind: "note", tone: "tip", text: stripMarks(t.replace(/^(💡|⭐)\s*/, "")) }); continue; }
    if (/^⚠️?/.test(t)) { out.push({ kind: "note", tone: "warn", text: stripMarks(t.replace(/^⚠️?\s*/, "")) }); continue; }
    if (STEP.test(t)) { out.push({ kind: "step", n: ++n, text: stripMarks(t.replace(STEP, "")) }); continue; }
    t = t.replace(/^[-•*]\s+/, "");
    out.push({ kind: "text", text: stripMarks(t) });
  }
  const last = out[out.length - 1];
  if (last && (last.kind === "text" || last.kind === "step") && /[؟?]\s*$/.test(last.text) && out.length > 1) out[out.length - 1] = { kind: "ask", text: last.text };
  return out;
}

type Katex = typeof import("katex");
let katexP: Promise<Katex> | null = null;
/** KaTeX (and its stylesheet) only load when a board is shown: nothing extra for everyone else. */
function loadKatex(): Promise<Katex> {
  katexP ??= Promise.all([import("katex"), import("katex/dist/katex.min.css")]).then(([k]) => (k as unknown as { default: Katex }).default ?? k);
  return katexP;
}

function Tex({ tex, display, k }: { tex: string; display?: boolean; k: Katex | null }) {
  const html = useMemo(() => {
    if (!k) return null;
    try { return k.renderToString(tex, { displayMode: !!display, throwOnError: false, strict: "ignore", trust: false, output: "html" }); } catch { return null; }
  }, [tex, display, k]);
  if (!html) return <code className="cb-src" dir="ltr">{tex}</code>;
  return <span className={display ? "cb-tex cb-tex-d" : "cb-tex"} dir="ltr" dangerouslySetInnerHTML={{ __html: html }} />;
}

/** A chalk sentence; «$…$» inside it is drawn as math. */
function Chalk({ text, k }: { text: string; k: Katex | null }) {
  const parts = text.split(/(\$[^$\n]{1,200}\$)/g);
  return <>{parts.map((p, i) => (p.length > 2 && p.startsWith("$") && p.endsWith("$") ? <Tex key={i} tex={p.slice(1, -1)} k={k} /> : <span key={i}>{p}</span>))}</>;
}

/**
 * «📋 السبورة»: the explanation written on a chalkboard, line after line like a teacher at the board —
 * a title, numbered steps, each equation on its own line (real math: fractions, roots, powers, sums,
 * integrals, matrices), the final answer boxed, and the check question at the bottom.
 * `live` = the answer just arrived → the lines are written one by one; otherwise shown at once.
 */
export function Chalkboard({ text, live, lang = "ar" }: { text: string; live?: boolean; lang?: string }) {
  const lines = useMemo(() => parseBoard(text), [text]);
  const [k, setK] = useState<Katex | null>(null);
  // Written line by line: only the lines written so far are on the board, the newest one kept in view.
  const [shown, setShown] = useState(live ? 1 : Number.MAX_SAFE_INTEGER);
  const all = shown >= lines.length;
  const setAll = (v: boolean) => v && setShown(Number.MAX_SAFE_INTEGER);
  const board = useRef<HTMLDivElement>(null);
  useEffect(() => { let on = true; loadKatex().then((x) => on && setK(() => x)).catch(() => {}); return () => { on = false; }; }, []);
  useEffect(() => {
    if (all) return;
    const t = window.setTimeout(() => setShown((n) => n + 1), 900);
    return () => window.clearTimeout(t);
  }, [all, shown]);
  useEffect(() => {
    if (!live || shown > lines.length) return;
    const el = board.current?.lastElementChild?.previousElementSibling as HTMLElement | null | undefined;
    el?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }, [shown, live, lines.length]);
  const ar = lang !== "en";
  return (
    <figure className={`cb${live ? " cb-live" : ""}`} dir={ar ? "rtl" : "ltr"}>
      <div ref={board} className="cb-board" aria-label={ar ? "السبورة" : "Whiteboard"}>
        {lines.slice(0, shown).map((l, i) => {
          switch (l.kind) {
            case "title": return <h4 key={i} className="cb-l cb-title" dir="auto"><Chalk text={l.text} k={k} /></h4>;
            case "step": return <p key={i} className="cb-l cb-step" dir="auto"><b className="cb-n">{l.n}</b><span><Chalk text={l.text} k={k} /></span></p>;
            case "eq": return <div key={i} className="cb-l cb-eq"><Tex tex={l.tex} display k={k} /></div>;
            case "answer": return <p key={i} className="cb-l cb-ans" dir="auto"><span aria-hidden>✅</span><span><Chalk text={l.text} k={k} /></span></p>;
            case "note": return <p key={i} className={`cb-l cb-note cb-${l.tone}`} dir="auto"><span aria-hidden>{l.tone === "tip" ? "💡" : "⚠️"}</span><span><Chalk text={l.text} k={k} /></span></p>;
            case "ask": return <p key={i} className="cb-l cb-ask" dir="auto"><span aria-hidden>🎯</span><span><Chalk text={l.text} k={k} /></span></p>;
            default: return <p key={i} className="cb-l cb-text" dir="auto"><Chalk text={l.text} k={k} /></p>;
          }
        })}
        <i className="cb-chalk" aria-hidden />
      </div>
      {!all && <button type="button" className="cb-skip" onClick={() => setAll(true)}>{ar ? "⏭ اعرض السبورة كلها" : "⏭ Show it all"}</button>}
    </figure>
  );
}
