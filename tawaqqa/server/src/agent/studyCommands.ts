import { getActiveAttempt, getLearningProfile, recordAnswer } from "../learning.js";

const digits = (text: string) => text.replace(/[٠-٩]/g, (value) => String("٠١٢٣٤٥٦٧٨٩".indexOf(value)));
type Attempt = NonNullable<Awaited<ReturnType<typeof getActiveAttempt>>>;

function questionText(attempt: Attempt) {
  const index = attempt.answers.findIndex((choice) => choice === null || choice === undefined);
  const question = attempt.quiz.questions[index];
  if (!question) return "خلصت الأسئلة. افتح النتيجة من سجل اختباراتك.";
  const code = attempt.quiz.id.slice(0, 8) + "-" + (index + 1);
  return [attempt.meta.subject + " · " + attempt.meta.lesson,
    `سؤال ${index + 1} من ${attempt.quiz.questions.length}: ${question.stem}`,
    ...question.options.map((option, number) => `${number + 1}. ${option}`),
    `اكتب «حل ${code} 2» لو اختيارك التاني. بدّل 2 برقم إجابتك.`].join("\n");
}

/** Plain-text commands work with both Cloud API and WAHA. A reply identifies its original question. */
export async function studyCommand(uid: string, message: string, site: string): Promise<string | null> {
  const text = digits(message.trim());
  const resume = /^(?:كويز|كمّل الاختبار|كمل الاختبار|اختباري)[؟?!. ]*$/.test(text);
  const answer = /^حل\s+([a-f0-9]{8})-(\d{1,2})\s+([1-4])$/i.exec(text);
  if (resume || answer) {
    const attempt = await getActiveAttempt(uid);
    if (!attempt) return `مفيش اختبار مفتوح في حسابك. ابدأ اختبار فهم من ${site}، وبعدها ابعت «كويز» عشان تكمّله هنا.`;
    if (!answer) return questionText(attempt);
    const index = Number(answer[2]) - 1;
    const choice = Number(answer[3]) - 1;
    const current = attempt.answers.findIndex((value) => value === null || value === undefined);
    if (!attempt.quiz.id.startsWith(answer[1].toLowerCase()) || current !== index || choice >= attempt.quiz.questions[index]?.options.length)
      return "السؤال أو الاختيار اتغيّر. ده السؤال المفتوح دلوقتي:\n" + questionText(attempt);
    const saved = await recordAnswer(uid, attempt.quiz.id, index, choice);
    if (saved.status === "completed") return `اتحفظ التصحيح. نتيجتك ${saved.result.score} من ${saved.result.total}. تقدر تراجع أسباب الإجابات في سجل اختباراتك على ${site}`;
    const next = await getActiveAttempt(uid, attempt.quiz.id);
    return next ? questionText(next) : "افتح سجل الاختبارات عشان تراجع آخر نتيجة محفوظة.";
  }
  const time = /^(?:معايا|عندي)\s+(\d{1,2})\s*(?:دقيقة|دقايق|دقائق)[.!؟ ]*$/.exec(text);
  if (!time || Number(time[1]) < 1) return null;
  const profile = await getLearningProfile(uid);
  const concept = profile.concepts.find((entry) => entry.status === "focus");
  if (!concept) return `معاك ${time[1]} دقيقة. لسه مفيش إجابات كفاية تحدد مفهوم محتاج تدريب. اكتب اسم المادة والدرس اللي تحب تراجعه.`;
  return `في ${time[1]} دقيقة راجع «${concept.concept}» في ${concept.subject}. نسبة الإجابات الصحيحة ${concept.accuracy}% عبر ${concept.attempts} اختبارات. ابدأ بشرح الفكرة في جملة، وبعدها جرّب سؤال عليها من درس ${concept.lesson}.`;
}
