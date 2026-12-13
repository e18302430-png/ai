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
 * «📋 السبورة الذكية»: the explanation built on a smart board, step by step like a teacher at the board —
 * a title, numbered steps, each equation on its own glowing line (real math: fractions, roots, powers, sums,
 * integrals, matrices), the final answer hidden until the student tries, and the check question with
 * «✍️ أجاوب» / «💡 تلميح» that talk back to the tutor.
 * The student drives it: ▶ play / ⏸ pause, ⏮ ⏭ a step, «اعرض الكل»; the current line is in focus.
 * `live` = the answer just arrived → it plays; otherwise (old answers) it is shown complete.
 */
export function Chalkboard({ text, live, lang = "ar", onAsk, follow = true }: { text: string; live?: boolean; lang?: string; onAsk?: (text: string, send: boolean) => void; follow?: boolean }) {
  const lines = useMemo(() => parseBoard(text), [text]);
  const [k, setK] = useState<Katex | null>(null);
  const total = lines.length;
  const [shown, setShown] = useState(live ? 1 : total);
  const [playing, setPlaying] = useState(!!live);
  const [revealed, setRevealed] = useState(!live);
  const [zoom, setZoom] = useState<number | null>(null);
  const all = shown >= total;
  const board = useRef<HTMLDivElement>(null);
  useEffect(() => { let on = true; loadKatex().then((x) => on && setK(() => x)).catch(() => {}); return () => { on = false; }; }, []);
  useEffect(() => {
    if (all || !playing) return;
    // Equations get a little longer on the board than a sentence.
    const t = window.setTimeout(() => setShown((n) => Math.min(total, n + 1)), lines[shown - 1]?.kind === "eq" ? 1400 : 1000);
    return () => window.clearTimeout(t);
  }, [all, playing, shown, total, lines]);
  useEffect(() => { if (all) setPlaying(false); }, [all]);
  useEffect(() => {
    // Follow the line being written only in a lesson the student is looking at; a demo (landing) never
    // moves the page (it used to pull the home page down by itself).
    if (!live || !follow) return;
    const box = board.current?.getBoundingClientRect();
    if (!box || box.bottom < 0 || box.top > window.innerHeight) return;
    const el = board.current?.querySelector<HTMLElement>(".cb-cur");
    el?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }, [shown, live, follow]);
  const ar = lang !== "en";
  const tr = (a: string, e: string) => (ar ? a : e);
  const step = (d: number) => { setPlaying(false); setShown((n) => Math.max(1, Math.min(total, n + d))); };
  const cls = (i: number, c: string) => `cb-l ${c}${live && !all && i === shown - 1 ? " cb-cur" : ""}`;
  return (
    <figure className={`cb${live ? " cb-live" : ""}${all ? " cb-all" : ""}`} dir={ar ? "rtl" : "ltr"}>
      <header className="cb-bar">
        <span className="cb-badge"><i aria-hidden />📋 {tr("السبورة الذكية", "Smart board")}</span>
        <span className="cb-count" aria-live="polite">{all ? tr("✓ اكتملت", "✓ Complete") : tr(`خطوة ${shown} من ${total}`, `Step ${shown} of ${total}`)}</span>
      </header>
      <div className="cb-prog" aria-hidden><i style={{ width: `${(Math.min(shown, total) / Math.max(1, total)) * 100}%` }} /></div>
      <div ref={board} className="cb-board" aria-label={tr("السبورة", "Whiteboard")}>
        {lines.slice(0, shown).map((l, i) => {
          switch (l.kind) {
            case "title": return <h4 key={i} className={cls(i, "cb-title")} dir="auto"><Chalk text={l.text} k={k} /></h4>;
            case "step": return <p key={i} className={cls(i, "cb-step")} dir="auto"><b className="cb-n">{l.n}</b><span><Chalk text={l.text} k={k} /></span></p>;
            case "eq": return (
              <button type="button" key={i} className={cls(i, `cb-eq${zoom === i ? " cb-zoom" : ""}`)} onClick={() => setZoom(zoom === i ? null : i)} aria-label={tr("كبّر المعادلة", "Zoom equation")}>
                <Tex tex={l.tex} display k={k} />
              </button>
            );
            case "answer": return revealed
              ? <p key={i} className={cls(i, "cb-ans cb-open")} dir="auto"><span aria-hidden>✅</span><span><Chalk text={l.text} k={k} /></span></p>
              : <button type="button" key={i} className={cls(i, "cb-ans cb-hide")} onClick={() => setRevealed(true)}><span aria-hidden>👀</span><span>{tr("فكّر فيها ثانية الأول… وبعدين دوس واكشف الإجابة", "Think for a second… then tap to reveal")}</span></button>;
            case "note": return <p key={i} className={cls(i, `cb-note cb-${l.tone}`)} dir="auto"><span aria-hidden>{l.tone === "tip" ? "💡" : "⚠️"}</span><span><Chalk text={l.text} k={k} /></span></p>;
            case "ask": return (
              <div key={i} className={cls(i, "cb-ask")} dir="auto">
                <p><span aria-hidden>🎯</span><span><Chalk text={l.text} k={k} /></span></p>
                {onAsk && (
                  <span className="cb-ask-go">
                    <button type="button" onClick={() => onAsk(tr("إجابتي على سؤال السبورة: ", "My answer to the board question: "), false)}>✍️ {tr("أجاوب", "Answer")}</button>
                    <button type="button" onClick={() => onAsk(tr(`اديني تلميح بس (من غير الإجابة) للسؤال ده: ${l.text}`, `Just a hint (not the answer) for: ${l.text}`), true)}>💡 {tr("تلميح", "Hint")}</button>
                  </span>
                )}
              </div>
            );
            default: return <p key={i} className={cls(i, "cb-text")} dir="auto"><Chalk text={l.text} k={k} /></p>;
          }
        })}
        {live && !all && <i className="cb-pen" aria-hidden />}
      </div>
      {live && total > 1 && (
        <nav className="cb-ctl" aria-label={tr("التحكم في السبورة", "Board controls")}>
          <button type="button" onClick={() => step(-1)} disabled={shown <= 1} aria-label={tr("الخطوة اللي فاتت", "Previous step")}>{ar ? "⏭" : "⏮"}</button>
          <button type="button" className="cb-play" onClick={() => (all ? (setShown(1), setPlaying(true)) : setPlaying((p) => !p))}>
            {all ? `↺ ${tr("من الأول", "Replay")}` : playing ? `⏸ ${tr("وقّف", "Pause")}` : `▶ ${tr("كمّل", "Play")}`}
          </button>
          <button type="button" onClick={() => step(1)} disabled={all} aria-label={tr("الخطوة الجاية", "Next step")}>{ar ? "⏮" : "⏭"}</button>
          {!all && <button type="button" className="cb-allbtn" onClick={() => { setPlaying(false); setShown(total); }}>{tr("اعرض الكل", "Show all")}</button>}
        </nav>
      )}
    </figure>
  );
}
