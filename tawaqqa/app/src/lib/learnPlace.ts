import { THANAWEYA_TRACKS, type Subject, type Track } from "./catalog";
import { AZHAR_TRACKS, subjectsFor } from "./subjects";
import type { StudyPlace } from "./studentProfile";
import { curriculumSlug } from "./curriculumCatalog";

export type LearnSys = "thanaweya" | "azhar" | "bac" | "university";

/** The student's stage → what «/api/learn» needs (system, track, curriculum key) and their subject list. */
export function learnPlace(place: StudyPlace | null | undefined): { sys: LearnSys; track: string; curriculumKey: string; subjects: Subject[] } {
  if (place?.kind === "uni") return { sys: "university", track: place.facultyId, curriculumKey: `university:${place.universityId}:${place.facultyId}:year-${place.year}`, subjects: subjectsFor(place.facultyId) };
  if (place?.kind === "school") {
    const t = (place.system === "azhar" ? AZHAR_TRACKS : THANAWEYA_TRACKS).find((x: Track) => x.id === place.trackId);
    return { sys: place.system === "azhar" ? "azhar" : /^bac/.test(place.trackId) ? "bac" : "thanaweya", track: t?.ar ?? place.trackId, curriculumKey: `${place.system}:${place.trackId}`, subjects: t?.subjects ?? [] };
  }
  const t = THANAWEYA_TRACKS[0];
  return { sys: "thanaweya", track: t.ar, curriculumKey: `thanaweya:${t.id}`, subjects: t.subjects };
}

/** A stable key for a subject name (its English catalog name when known). */
export function subjectKeyOf(subjects: Subject[], name: string) {
  const known = subjects.find((item) => item.ar === name || item.en === name);
  return curriculumSlug(known?.en ?? name);
}

/** «⚡ تحدّي ٦٠ ثانية» points: 100 a right answer + up to 50 for speed (seconds left of 10). */
export function duelPoints(answers: { correct: boolean; secondsLeft: number }[]) {
  return answers.reduce((sum, a) => sum + (a.correct ? 100 + Math.round(Math.max(0, Math.min(10, a.secondsLeft)) * 5) : 0), 0);
}
