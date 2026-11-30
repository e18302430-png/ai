// Egyptian education catalog: every Thanaweya grade under the current system (revised
// Thanaweya + the new Egyptian Baccalaureate) and all Egyptian universities & faculties.
// Data: lib/catalog-data.json — researched in docs/experts/10-egypt-catalog.md (verify yearly).
import data from "./catalog-data.json";

export type Level = "thanaweya" | "university";

export interface Subject {
  ar: string;
  en: string;
  counted?: boolean;
}
export interface Track {
  id: string; // "<grade>:<track>"
  ar: string;
  en: string;
  subjects: Subject[];
}

type Grade = { id: string; ar: string; en: string; tracks: { id: string; ar: string; en: string; subjects: Subject[] }[] };
const grades = data.thanaweya.grades as Grade[];

export const THANAWEYA_NOTE = data.thanaweya.system_note_ar as string;

/** Flattened grade × track list; the 3rd secondary (exam year) first. */
export const THANAWEYA_TRACKS: Track[] = [...grades]
  .sort((a, b) => (a.id === "g3" ? -1 : b.id === "g3" ? 1 : 0))
  .flatMap((g) =>
    g.tracks.map((t) => ({
      id: `${g.id}:${t.id}`,
      ar: g.tracks.length > 1 || g.id === "bac" ? `${g.ar} — ${t.ar}` : g.ar,
      en: g.tracks.length > 1 || g.id === "bac" ? `${g.en} — ${t.en}` : g.en,
      subjects: t.subjects,
    })),
  );

export type UniType = "public" | "azhar" | "national" | "private" | "international" | "technological";
export interface University {
  id: string;
  ar: string;
  en: string;
  type: UniType;
  /** Governorate of the main campus. */
  gov: string;
}
export const UNIVERSITIES = data.universities as University[];
export const UNI_GROUPS: { type: UniType; ar: string; en: string }[] = [
  { type: "public", ar: "جامعات حكومية", en: "Public universities" },
  { type: "azhar", ar: "جامعة الأزهر", en: "Al-Azhar" },
  { type: "national", ar: "جامعات أهلية", en: "National (Ahliya) universities" },
  { type: "private", ar: "جامعات خاصة", en: "Private universities" },
  { type: "international", ar: "جامعات دولية وفروع أجنبية", en: "International universities" },
  { type: "technological", ar: "جامعات تكنولوجية", en: "Technological universities" },
];

export const FACULTIES = data.faculties as { id: string; ar: string; en: string }[];

export interface Governorate {
  id: string;
  ar: string;
  en: string;
}
/** All 27 governorates, in the order students think of them (big cities first). */
export const GOVERNORATES = (data as unknown as { governorates: Governorate[] }).governorates;
