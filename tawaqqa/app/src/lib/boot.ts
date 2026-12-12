// The static boot shell in index.html (#boot) shows the landing's first words before the app loads.
// Fade it out once the real screen has painted underneath. Safe to call many times.
export function hideBoot() {
  const el = typeof document !== "undefined" ? document.getElementById("boot") : null;
  if (!el || el.hidden) return;
  requestAnimationFrame(() => {
    el.classList.add("out");
    setTimeout(() => el.remove(), 300);
  });
}

/** True once: the visitor tapped the shell's CTA before the app was ready. */
export function takeBootTap(): boolean {
  const w = window as unknown as { __bootCta?: number };
  const tapped = !!w.__bootCta;
  w.__bootCta = 0;
  return tapped;
}

/** Whether the boot shell is on screen (the landing then skips its slow entrance: the words are already there). */
export function bootShown(): boolean {
  const el = typeof document !== "undefined" ? document.getElementById("boot") : null;
  return !!el && !el.hidden && !el.classList.contains("out");
}
