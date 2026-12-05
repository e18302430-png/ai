import type { StudyGoal } from "./studyServices";

const normalize = (text: string) => text.toLowerCase().replace(/[أإآ]/g, "ا").replace(/[َ-ْـ]/g, "");
const routes: [StudyGoal, RegExp][] = [
  ["understand", /مش فاهم|مش فاهمة|اشرح|افهم|فهمني|explain|understand/i],
  ["cards", /بطاقات|فلاش كارد|flashcards?/i],
  ["telegram", /تيليجرام|تليجرام|تلجرام|telegram|واتس|whats\s?app/i],
  ["qbank", /بنك (?:ال)?اسئلة|question bank/i],
  ["lecture", /محاضرة|تسجيل|lecture|recording/i],
  ["book", /كتاب|textbook|\bpdf\b/i],
  ["materials", /حلل|تحليل|ارفع|upload|analyse|analyze/i],
  ["plan", /جدول|خطة|انظم|ارتب وقت|schedule|plan my/i],
  ["summary", /ليلة الامتحان|مراجعة اخيرة|final review/i],
  ["exam", /اختبر|امتحن|كويز|اختبار|quiz|test me/i],
];

export function interpretStudyGoal(text: string, courses: { id: string; title: string }[]) {
  const normalized = normalize(text);
  const goal = routes.find(([, pattern]) => pattern.test(normalized))?.[0];
  const named = courses.filter((course) => course.title.trim() && normalized.includes(normalize(course.title.trim())));
  const course = named.length === 1 ? named[0] : undefined;
  const deadline = text.match(/بعد\s+[\d٠-٩]+\s+(?:أيام|ايام|يوم|ساعات)|بكرا|بكرة|غدًا|النهارده|النهاردة|tomorrow|today|\b\d{4}-\d{2}-\d{2}\b/i)?.[0];
  const lesson = text.match(/(?:مش فاهم[ةه]?|اشرحلي|اشرح لي|اشرح|أفهم|افهم|explain|understand)\s+(.+)/i)?.[1]
    ?.split(/\s+(?:بكرا|بكرة|قبل الامتحان|tomorrow|today)|[،,؟?]/)[0].trim();
  return { goal, course, deadline, lesson: lesson?.slice(0, 200) };
}
