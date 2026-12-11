import { prefersReduced } from "../screens/landing/fx";

export const INTRO_KEY = "tawaqqa.intro.v1";
/** Show the «توقّع» opening once per browser session (opening the app, not every screen change). */
export function shouldPlayIntro(): boolean {
  if (typeof window === "undefined" || prefersReduced()) return false;
  try {
    // First visit (usually straight from a Reel) or a deep link: the button matters more than the show.
    if (location.search || location.hash) return false;
    if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return false;
    if (!localStorage.getItem("tawaqqa.returning")) { localStorage.setItem("tawaqqa.returning", "1"); return false; }
    return sessionStorage.getItem(INTRO_KEY) !== "1";
  } catch { return false; }
}
