// Where the student studies, picked once at onboarding and reused everywhere (new analysis,
// library, tutor style). Stored in profiles.track as a compact string so no schema change is
// needed:  "uni|<gov>|<universityId>|<facultyId>|<year>"   or   "school|<thanaweya|azhar>|<trackId>"
import { FACULTIES, GOVERNORATES, THANAWEYA_TRACKS, UNIVERSITIES } from "./catalog";
import { AZHAR_TRACKS } from "./subjects";

export type StudyPlace =
  | { kind: "uni"; gov: string; universityId: string; facultyId: string; year: number }
  | { kind: "school"; system: "thanaweya" | "azhar"; trackId: string; gov?: string };

export function encodePlace(p: StudyPlace): string {
  return p.kind === "uni" ? ["uni", p.gov, p.universityId, p.facultyId, String(p.year)].join("|") : ["school", p.system, p.trackId, ...(p.gov ? [p.gov] : [])].join("|");
}

export function decodePlace(track: string | null | undefined): StudyPlace | null {
  const parts = (track ?? "").split("|");
  if (parts[0] === "uni" && parts[2] && parts[3]) return { kind: "uni", gov: parts[1] ?? "", universityId: parts[2], facultyId: parts[3], year: Number(parts[4]) || 1 };
  if (parts[0] === "school" && (parts[1] === "thanaweya" || parts[1] === "azhar") && parts[2]) return { kind: "school", system: parts[1], trackId: parts[2], ...(parts[3] ? { gov: parts[3] } : {}) };
  return null;
}

/** Human label, e.g. "طب بشري — جامعة المنصورة · الفرقة 2" or "الصف الثالث الثانوي — علمي علوم". */
export function placeLabel(p: StudyPlace | null, lang: "ar" | "en"): string {
  if (!p) return "";
  if (p.kind === "uni") {
    const u = UNIVERSITIES.find((x) => x.id === p.universityId)?.[lang] ?? "";
    const f = FACULTIES.find((x) => x.id === p.facultyId)?.[lang] ?? "";
    return `${f} — ${u} · ${lang === "ar" ? `الفرقة ${p.year}` : `Year ${p.year}`}`;
  }
  const list = p.system === "azhar" ? AZHAR_TRACKS : THANAWEYA_TRACKS;
  return list.find((t) => t.id === p.trackId)?.[lang] ?? "";
}

export const govName = (id: string, lang: "ar" | "en") => GOVERNORATES.find((g) => g.id === id)?.[lang] ?? "";
