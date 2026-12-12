import { isPlain, parseVisual, type Block } from "../lib/visualText";
import "./visual-text.css";

/** Turn it off to show every explanation as plain text again (nothing else depends on it). */
export const VISUAL_TEXT = true;

const TONE: Record<string, { icon: string; cls: string }> = {
  example: { icon: "💡", cls: "vt-ex" },
  warn: { icon: "⚠️", cls: "vt-warn" },
  tip: { icon: "⭐", cls: "vt-tip" },
  sum: { icon: "📝", cls: "vt-sum" },
};

function One({ b, i }: { b: Block; i: number }) {
  const d = { ["--i" as string]: Math.min(i, 12) };
  switch (b.kind) {
    case "heading":
      return <h4 className="vt-h" style={d}><span aria-hidden>{b.icon}</span><span dir="auto">{b.text}</span></h4>;
    case "steps":
      return (
        <ol className="vt-steps" style={d}>
          {b.items.map((s, k) => <li key={k} style={{ ["--k" as string]: k }}><span className="vt-n" aria-hidden>{k + 1}</span><p dir="auto">{s}</p></li>)}
        </ol>
      );
    case "bullets":
      return <ul className="vt-bul" style={d}>{b.items.map((s, k) => <li key={k} dir="auto">{s}</li>)}</ul>;
    case "formula":
      return <div className="vt-f" style={d} dir="ltr"><span aria-hidden>📐</span><code>{b.text}</code></div>;
    case "callout": {
      const t = TONE[b.tone];
      return <div className={`vt-c ${t.cls}`} style={d}><span aria-hidden>{t.icon}</span><p dir="auto">{b.text}</p></div>;
    }
    case "question":
      return <div className="vt-q" style={d}><span aria-hidden>🎯</span><p dir="auto">{b.text}</p></div>;
    default:
      return <p className="vt-p" style={d} dir="auto">{b.text}</p>;
  }
}

/**
 * «الشرح بالجرافيك»: the same answer, drawn — section cards, a steps timeline, formula boxes, «مثال/مهم»
 * callouts and the check question as a target card. Text with no structure is shown exactly as before.
 * `still` = no entrance animation (old messages, half-typed answers).
 */
export function VisualText({ text, still }: { text: string; still?: boolean }) {
  if (!VISUAL_TEXT) return <>{text}</>;
  const blocks = parseVisual(text);
  if (isPlain(blocks)) return <>{text}</>;
  // The blocks carry their own dir, so the box's dir=auto finds nothing: set it from the text itself.
  const dir = /[\u0600-\u06FF]/.test(text) ? "rtl" : "ltr";
  return <div className={`vt${still ? " vt-still" : ""}`} dir={dir}>{blocks.map((b, i) => <One key={i} b={b} i={i} />)}</div>;
}
