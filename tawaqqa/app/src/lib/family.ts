/** «👨‍👩‍👧 خصم الإخوات»: a parent shares /?family=<token>; the sibling's checkout then offers half price. */
export const FAMILY_KEY = "tawaqqa.family";
export function captureFamily() {
  try {
    const q = new URLSearchParams(location.search);
    const f = q.get("family");
    if (!f) return;
    if (/^[A-Za-z0-9_-]{34}$/.test(f)) localStorage.setItem(FAMILY_KEY, f);
    q.delete("family");
    history.replaceState(history.state, "", location.pathname + (q.size ? `?${q}` : "") + location.hash);
  } catch { /* private mode */ }
}
export function familyToken(): string | null {
  try { return localStorage.getItem(FAMILY_KEY); } catch { return null; }
}
export const familyPrice = (egp: number) => Math.ceil(egp / 2);
