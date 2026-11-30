// Leak tracing. Every text a signed-in student copies out of the platform carries an invisible
// fingerprint (zero-width characters encoding the first 8 hex chars of their account id), repeated
// through the text so even a partial copy keeps it. Admin → «تتبّع تسريب» decodes it.
const ZW = ["​", "‌", "‍", "⁠"]; // 2 bits each
const MARK = "⁣"; // invisible separator wraps each fingerprint

export function encodeFingerprint(hex8: string): string {
  let out = MARK;
  for (const ch of hex8.toLowerCase()) {
    const v = parseInt(ch, 16);
    if (Number.isNaN(v)) continue;
    out += ZW[(v >> 2) & 3] + ZW[v & 3];
  }
  return out + MARK;
}

/** Returns every fingerprint found in a pasted text (usually one). */
export function decodeFingerprints(text: string): string[] {
  const found = new Set<string>();
  const re = new RegExp(`${MARK}([${ZW.join("")}]{16})${MARK}`, "g");
  for (const m of text.matchAll(re)) {
    let hex = "";
    for (let i = 0; i < 16; i += 2) hex += ((ZW.indexOf(m[1][i]) << 2) | ZW.indexOf(m[1][i + 1])).toString(16);
    found.add(hex);
  }
  return [...found];
}

/** Weave the fingerprint into the text every ~120 characters (at spaces, so it survives partial copies). */
export function weave(text: string, hex8: string): string {
  const fp = encodeFingerprint(hex8);
  let out = "";
  let since = 0;
  for (const ch of text) {
    out += ch;
    since++;
    if (since >= 120 && (ch === " " || ch === "\n")) {
      out += fp;
      since = 0;
    }
  }
  return fp + out;
}

let installed: ((e: ClipboardEvent) => void) | null = null;
export function installCopyFingerprint(userId: string) {
  const hex8 = userId.replace(/-/g, "").slice(0, 8);
  if (installed) document.removeEventListener("copy", installed);
  installed = (e: ClipboardEvent) => {
    const sel = document.getSelection()?.toString() ?? "";
    const target = e.target as HTMLElement | null;
    if (sel.length < 40 || target?.closest("input, textarea, .admin-zone")) return;
    e.clipboardData?.setData("text/plain", weave(sel, hex8));
    e.preventDefault();
  };
  document.addEventListener("copy", installed);
}
