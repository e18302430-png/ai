import { createContext, useContext } from "react";
import { dict, type T } from "../lib/i18n";
import type { Lang } from "../lib/types";

export const LangCtx = createContext<{ lang: Lang; t: T }>({ lang: "ar", t: dict.ar });
export const useT = () => useContext(LangCtx);

export const tierColor = (p: number) =>
  p >= 0.75 ? "var(--t-very)" : p >= 0.5 ? "var(--t-likely)" : p >= 0.3 ? "var(--t-possible)" : "var(--t-unlikely)";

export const fmtDate = (iso: string, lang: Lang) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB", { weekday: "short", day: "numeric", month: "short" });
};
