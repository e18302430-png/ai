/**
 * Arabic counted nouns, the way students say them: «سؤال واحد · سؤالين · 3 أسئلة · 11 سؤال».
 * The app used to print «فاضل 8 سؤال», «فاضل 2 أيام», «4 امتحان بالحل»… Western digits, like the rest of the app.
 */
type Forms = readonly [one: string, two: string, few: string, many: string];

export const NOUNS = {
  question: ["سؤال واحد", "سؤالين", "أسئلة", "سؤال"],
  day: ["يوم واحد", "يومين", "أيام", "يوم"],
  topic: ["موضوع واحد", "موضوعين", "مواضيع", "موضوع"],
  exam: ["امتحان واحد", "امتحانين", "امتحانات", "امتحان"],
  task: ["مهمة واحدة", "مهمتين", "مهام", "مهمة"],
  lesson: ["درس واحد", "درسين", "دروس", "درس"],
  file: ["ملف واحد", "ملفين", "ملفات", "ملف"],
} as const satisfies Record<string, Forms>;

export function arCount(n: number, noun: keyof typeof NOUNS): string {
  const [one, two, few, many] = NOUNS[noun];
  if (n === 1) return one;
  if (n === 2) return two;
  return `${n} ${n >= 3 && n <= 10 ? few : many}`;
}
