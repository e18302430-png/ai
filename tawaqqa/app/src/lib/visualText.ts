/**
 * «الشرح بالجرافيك»: turns a tutor/lesson answer (plain text with light markdown) into visual blocks —
 * section cards, numbered steps (a timeline), bullet chips, formula boxes, «مثال / مهم» callouts and the closing
 * check question. Pure, zero tokens, no prompt changes. Anything it can't read stays a plain paragraph, and
 * text that has no structure at all is shown exactly as before (`isPlain`).
 */

export type Callout = "example" | "warn" | "tip" | "sum";
export type Block =
  | { kind: "heading"; text: string; icon: string }
  | { kind: "steps"; items: string[] }
  | { kind: "bullets"; items: string[] }
  | { kind: "formula"; text: string }
  | { kind: "callout"; tone: Callout; text: string }
  | { kind: "question"; text: string }
  | { kind: "para"; text: string };

const STEP = /^\s*(?:\d{1,2}|[٠-٩]{1,2})\s*[.)\-–:]\s+/;
const BULLET = /^\s*(?:[-•*▪●◦]|✓|✔️?|👉)\s+/;
const HASH = /^\s*#{1,4}\s+/;
const ARABIC_WORD = /[؀-ۿ]{2,}/g;

/** «**مهم**» → «مهم» (an unclosed «**» at the end of a half-typed answer is dropped too). */
export function stripMarks(s: string): string {
  return s.replace(/\*\*(.+?)\*\*/g, "$1").replace(/__(.+?)__/g, "$1").replace(/\*\*/g, "").replace(/`([^`]+)`/g, "$1").trim();
}

const CALLOUTS: [RegExp, Callout][] = [
  [/^(?:💡\s*)?(?:مثال|مثلا|مثلًا|على سبيل المثال|example)(?=[\s:：-]|$)\s*[:：-]?/i, "example"],
  [/^(?:⚠️?\s*)?(?:مهم|انتبه|خلي بالك|خد بالك|تحذير|غلطة شائعة|note|important)(?=[\s:：-]|$)\s*[:：-]?/i, "warn"],
  [/^(?:💡|⭐|🔑)\s*/, "tip"],
  [/^(?:📝\s*)?(?:الخلاصة|خلاصة|باختصار|الملخص|summary)(?=[\s:：-]|$)\s*[:：-]?/i, "sum"],
];

/** Heading icon from its words: a definition, a law, an example, steps, a summary… */
export function headingIcon(h: string): string {
  if (/تعريف|يعني إيه|مفهوم|definition/i.test(h)) return "📘";
  if (/قانون|قاعدة|معادلة|علاقة|formula|law|rule/i.test(h)) return "📐";
  if (/مثال|تطبيق|example/i.test(h)) return "💡";
  if (/خطو|إزاي|طريقة|steps|how/i.test(h)) return "🪜";
  if (/خلاصة|ملخص|باختصار|summary/i.test(h)) return "📝";
  if (/امتحان|سؤال|أسئلة|exam|question/i.test(h)) return "🎯";
  if (/غلط|انتبه|تحذير|mistake/i.test(h)) return "⚠️";
  if (/فرق|مقارنة|compare|vs/i.test(h)) return "⚖️";
  return "✨";
}

/** A law/formula line: has «=» and a symbol (a Latin letter), few Arabic words — never a plain sum of numbers. */
export function isFormula(line: string): boolean {
  const s = stripMarks(line);
  if (s.length > 90 || !/[=≈∝]/.test(s) || !/[A-Za-zΑ-ω]/.test(s)) return false;
  return (s.match(ARABIC_WORD) ?? []).length <= 4;
}

function isHeading(raw: string, next: string | undefined): string | null {
  if (HASH.test(raw)) return stripMarks(raw.replace(HASH, ""));
  const t = raw.trim();
  // A whole line in bold: «**قانون أوم**».
  const bold = t.match(/^\*\*(.{2,70})\*\*[:：]?$/);
  if (bold) return stripMarks(bold[1]).replace(/[:：]\s*$/, "");
  // A short line ending with «:» followed by more text: «أول حاجة: التعريف:».
  if (/^[^.!?؟]{2,50}[:：]$/.test(t) && next !== undefined && next.trim() !== "" && !STEP.test(t) && !BULLET.test(t)) return stripMarks(t.slice(0, -1));
  return null;
}

export function parseVisual(text: string): Block[] {
  const lines = text.replace(/\r/g, "").split("\n");
  const out: Block[] = [];
  const push = (b: Block) => {
    const last = out[out.length - 1];
    if (b.kind === "steps" && last?.kind === "steps") { last.items.push(...b.items); return; }
    if (b.kind === "bullets" && last?.kind === "bullets") { last.items.push(...b.items); return; }
    out.push(b);
  };
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw.trim() || /^\s*[-*_]{3,}\s*$/.test(raw)) continue;
    const next = lines.slice(i + 1).find((l) => l.trim());
    const h = isHeading(raw, next);
    if (h) { push({ kind: "heading", text: h, icon: headingIcon(h) }); continue; }
    if (STEP.test(raw)) { push({ kind: "steps", items: [stripMarks(raw.replace(STEP, ""))] }); continue; }
    if (BULLET.test(raw)) {
      const body = raw.replace(BULLET, "");
      if (isFormula(body)) push({ kind: "formula", text: stripMarks(body) });
      else push({ kind: "bullets", items: [stripMarks(body)] });
      continue;
    }
    if (isFormula(raw)) { push({ kind: "formula", text: stripMarks(raw) }); continue; }
    const t = raw.trim();
    const c = CALLOUTS.find(([re]) => re.test(t));
    if (c) { push({ kind: "callout", tone: c[1], text: stripMarks(t) }); continue; }
    push({ kind: "para", text: stripMarks(t) });
  }
  // The closing check question («سؤال سريع: … ؟»): the last paragraph when it asks something.
  const last = out[out.length - 1];
  if (last && (last.kind === "para" || last.kind === "callout") && /[؟?]\s*$/.test(last.text) && out.length > 1) {
    out[out.length - 1] = { kind: "question", text: last.text };
  }
  return out;
}

/** Nothing to draw (one or two paragraphs): show the answer exactly as it was. */
export function isPlain(blocks: Block[]): boolean {
  return blocks.every((b) => b.kind === "para") || blocks.length < 2;
}

/** All the words of the blocks, in order (for tests: nothing the student wrote/received is lost). */
export function blocksText(blocks: Block[]): string {
  return blocks.map((b) => ("items" in b ? b.items.join(" ") : b.text)).join(" ");
}
