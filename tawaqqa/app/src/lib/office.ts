/**
 * Word and PowerPoint on the student's phone → plain text the analysis can read.
 * University lecture slides are very often .pptx and handouts .docx; before this they were refused
 * outright. Both are zip files of XML: we unzip in the browser (fflate, ~8 KB), keep the words in
 * order (slide by slide, paragraph by paragraph) and send a small text file instead of the original.
 * Old binary .doc / .ppt can't be read this way: the student is told exactly how to fix it.
 */
import { unzipSync, strFromU8 } from "fflate";

export type OfficeKind = "docx" | "pptx" | "legacy" | null;

export function officeKind(file: { name: string; type: string }): OfficeKind {
  const n = file.name.toLowerCase();
  if (/\.docx$/.test(n) || file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") return "docx";
  if (/\.pptx$/.test(n) || file.type === "application/vnd.openxmlformats-officedocument.presentationml.presentation") return "pptx";
  if (/\.(doc|ppt)$/.test(n) || file.type === "application/msword" || file.type === "application/vnd.ms-powerpoint") return "legacy";
  return null;
}

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (_, e: string) =>
  e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e.toLowerCase()] ?? "");

/** Paragraphs of one XML part: text runs (<w:t>, <a:t>) joined, a new line per paragraph (</w:p>, </a:p>). */
export function xmlParagraphs(xml: string, run: "w" | "a"): string[] {
  const out: string[] = [];
  for (const para of xml.split(new RegExp(`</${run}:p>`))) {
    const parts: string[] = [];
    const re = new RegExp(`<${run}:(t)(?:\\s[^>]*)?>([\\s\\S]*?)</${run}:t>|<${run}:tab\\s*/>|<${run}:br\\s*/>`, "g");
    for (let m = re.exec(para); m; m = re.exec(para)) parts.push(m[1] ? decode(m[2]) : " ");
    const line = parts.join("").replace(/\s+/g, " ").trim();
    if (line) out.push(line);
  }
  return out;
}

const num = (path: string) => Number(/(\d+)\.xml$/.exec(path)?.[1] ?? 0);

/** The words of a .docx / .pptx, in reading order. Throws "office_empty" when there is (almost) no text. */
export function officeText(bytes: Uint8Array, kind: "docx" | "pptx"): string {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes, { filter: (f) => (kind === "docx" ? /^word\/(document|footnotes)\.xml$/.test(f.name) : /^ppt\/(slides|notesSlides)\/\w+\d+\.xml$/.test(f.name)) });
  } catch {
    throw new Error("office_broken");
  }
  let text = "";
  if (kind === "docx") {
    const doc = files["word/document.xml"];
    if (!doc) throw new Error("office_broken");
    text = xmlParagraphs(strFromU8(doc), "w").join("\n");
    const notes = files["word/footnotes.xml"];
    if (notes) { const f = xmlParagraphs(strFromU8(notes), "w"); if (f.length) text += `\n\n— حواشي —\n${f.join("\n")}`; }
  } else {
    const slides = Object.keys(files).filter((p) => p.startsWith("ppt/slides/")).sort((a, b) => num(a) - num(b));
    if (!slides.length) throw new Error("office_broken");
    text = slides.map((p) => {
      const n = num(p);
      const body = xmlParagraphs(strFromU8(files[p]), "a");
      const notes = files[`ppt/notesSlides/notesSlide${n}.xml`];
      // Speaker notes often hold the doctor's explanation; slide-number placeholders are noise.
      const said = notes ? xmlParagraphs(strFromU8(notes), "a").filter((l) => !/^\d+$/.test(l)) : [];
      return [`— شريحة ${n} —`, ...body, ...(said.length ? ["(ملاحظات المحاضر)", ...said] : [])].join("\n");
    }).join("\n\n");
  }
  if (text.replace(/— (شريحة \d+|حواشي) —|\(ملاحظات المحاضر\)|\s/g, "").length < 40) throw new Error("office_empty");
  return text.slice(0, 400_000);
}

/** A .docx / .pptx File → a .txt File the analysis reads (same name + .txt so the student recognises it). */
export async function officeToTextFile(file: File): Promise<File> {
  const kind = officeKind(file);
  if (kind === "legacy") throw new Error("office_legacy");
  if (kind !== "docx" && kind !== "pptx") throw new Error("unsupported_type");
  const text = officeText(new Uint8Array(await file.arrayBuffer()), kind);
  return new File([`[${file.name}]\n${text}`], `${file.name}.txt`, { type: "text/plain" });
}
