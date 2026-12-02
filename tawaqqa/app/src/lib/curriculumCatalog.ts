import data from "./catalog-data.json";
import { FACULTIES, UNIVERSITIES, type Subject } from "./catalog";
import { AZHAR_TRACKS, FACULTY_SUBJECTS } from "./subjects";
import type { StudyPlace } from "./studentProfile";

export type CurriculumNodeKind = "system" | "grade" | "track" | "university" | "faculty" | "year" | "subject";
export type CurriculumSystem = "thanaweya" | "azhar" | "bac" | "university";

/** Catalog navigation only: not proof that a syllabus is official or complete. */
export interface CurriculumNode {
  id: string;
  parentId: string | null;
  kind: CurriculumNodeKind;
  system: CurriculumSystem;
  key: string;
  nameAr: string;
  nameEn: string;
  verification: "catalog_only";
  scopeNote?: string;
}

export function curriculumSlug(value: string): string {
  return value.normalize("NFKC").toLocaleLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآ]/g, "ا").replace(/ى/g, "ي")
    .replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 180);
}

const node = (
  id: string, parentId: string | null, kind: CurriculumNodeKind, system: CurriculumSystem,
  key: string, nameAr: string, nameEn: string, scopeNote?: string,
): CurriculumNode => ({ id, parentId, kind, system, key, nameAr, nameEn, verification: "catalog_only", ...(scopeNote ? { scopeNote } : {}) });

function subjectNodes(parentId: string, system: CurriculumSystem, curriculumKey: string, subjects: Subject[], note?: string): CurriculumNode[] {
  const seen = new Set<string>();
  return subjects.map((subject) => {
    const subjectKey = curriculumSlug(subject.en || subject.ar);
    const id = parentId + ":subject:" + subjectKey;
    if (seen.has(id)) return null;
    seen.add(id);
    return node(id, parentId, "subject", system, curriculumKey + ":" + subjectKey, subject.ar, subject.en, note);
  }).filter((item): item is CurriculumNode => item !== null);
}

/** Build available school grades/tracks/subjects. No lesson nodes are fabricated. */
export function buildSchoolCurriculumCatalog(): CurriculumNode[] {
  const result: CurriculumNode[] = [];
  const thanaweyaRoot = "system:thanaweya";
  const azharRoot = "system:azhar";
  result.push(
    node(thanaweyaRoot, null, "system", "thanaweya", "thanaweya", "الثانوية العامة والبكالوريا المصرية", "Thanaweya Amma & Egyptian Baccalaureate"),
    node(azharRoot, null, "system", "azhar", "azhar", "الثانوية الأزهرية", "Al-Azhar secondary"),
  );

  for (const grade of data.thanaweya.grades) {
    const gradeSystem: CurriculumSystem = grade.id === "bac" ? "bac" : "thanaweya";
    const gradeId = thanaweyaRoot + ":grade:" + grade.id;
    result.push(node(gradeId, thanaweyaRoot, "grade", gradeSystem, "thanaweya:" + grade.id, grade.ar, grade.en));
    for (const track of grade.tracks) {
      const trackId = gradeId + ":track:" + track.id;
      const curriculumKey = "thanaweya:" + grade.id + ":" + track.id;
      result.push(node(trackId, gradeId, "track", gradeSystem, curriculumKey, track.ar, track.en));
      result.push(...subjectNodes(trackId, gradeSystem, curriculumKey, track.subjects));
    }
  }

  for (const track of AZHAR_TRACKS) {
    const trackId = azharRoot + ":track:" + track.id;
    const curriculumKey = "azhar:" + track.id;
    result.push(node(trackId, azharRoot, "track", "azhar", curriculumKey, track.ar, track.en));
    result.push(...subjectNodes(trackId, "azhar", curriculumKey, track.subjects));
  }
  return result;
}

/** Selected university path; faculty subject lists are generic suggestions, not official syllabi. */
export function buildSelectedUniversityCurriculum(place: Extract<StudyPlace, { kind: "uni" }>): CurriculumNode[] {
  const university = UNIVERSITIES.find((item) => item.id === place.universityId);
  const faculty = FACULTIES.find((item) => item.id === place.facultyId);
  if (!university || !faculty) return [];
  const rootId = "system:university";
  const universityId = rootId + ":university:" + university.id;
  const facultyId = universityId + ":faculty:" + faculty.id;
  const yearId = facultyId + ":year:" + place.year;
  const curriculumKey = "university:" + university.id + ":" + faculty.id + ":year-" + place.year;
  const subjects = FACULTY_SUBJECTS[faculty.id]?.subjects ?? [];
  return [
    node(rootId, null, "system", "university", "university", "الجامعات المصرية", "Egyptian universities"),
    node(universityId, rootId, "university", "university", "university:" + university.id, university.ar, university.en),
    node(facultyId, universityId, "faculty", "university", "university:" + university.id + ":" + faculty.id, faculty.ar, faculty.en,
      "الكلية مأخوذة من اختيار الطالب؛ قائمة المواد إرشادية عامة وليست خطة رسمية خاصة بالجامعة."),
    node(yearId, facultyId, "year", "university", curriculumKey, "الفرقة " + place.year, "Year " + place.year,
      "الفرقة مأخوذة من اختيار الطالب؛ لم يتم التحقق من خطة دراسية رسمية لهذا العام."),
    ...subjectNodes(yearId, "university", curriculumKey, subjects,
      "مادة مقترحة من قائمة عامة للكلية؛ ليست إثباتًا أنها تُدرّس في هذه الجامعة أو الفرقة."),
  ];
}

/** Institution and faculty directories stay separate: source catalog has no verified mapping between them. */
export function buildUniversityDirectory(): CurriculumNode[] {
  const rootId = "system:university";
  const facultyRootId = rootId + ":faculty-directory";
  return [
    node(rootId, null, "system", "university", "university", "الجامعات المصرية", "Egyptian universities"),
    ...UNIVERSITIES.map((university) => node(rootId + ":university:" + university.id, rootId, "university", "university",
      "university:" + university.id, university.ar, university.en)),
    node(facultyRootId, rootId, "faculty", "university", "faculty-directory", "دليل الكليات", "Faculty directory",
      "قائمة كليات عامة؛ لا تمثل ارتباطًا موثقًا بين كل كلية وكل جامعة."),
    ...FACULTIES.map((faculty) => node(facultyRootId + ":" + faculty.id, facultyRootId, "faculty", "university",
      "faculty:" + faculty.id, faculty.ar, faculty.en)),
  ];
}
