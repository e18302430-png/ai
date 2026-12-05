import { prefersReduced } from "../screens/landing/fx";

export const INTRO_KEY = "tawaqqa.intro.v1";
/** Show the «توقّع» opening once per browser session (opening the app, not every screen change). */
export function shouldPlayIntro(): boolean {
  if (typeof window === "undefined" || prefersReduced()) return false;
  try { return sessionStorage.getItem(INTRO_KEY) !== "1"; } catch { return true; }
}
