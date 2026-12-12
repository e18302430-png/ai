/** DEV-ONLY: «مراحل المهم» with sample stages (one of each picture kind). */
import { useState } from "react";
import type { SavedAnalysis, Stage } from "../lib/types";
import { StagesStrip, StagesTab } from "../ui/Stages";

const T = (id: string, name: string, score: number) => ({ id, name, chapter: "الفصل 1", probability: score, tier: "high", score, key_points: [], why: "", likely_question_forms: [], signals: {}, times_asked: 0, exams_seen: 0, last_asked: null, emphasis_evidence: [] });
const Q = (stem: string, options: string[], why: string) => ({ stem, options, answer: options[0], correct_option: 0, why });
const base = { explain: "المقاومة بتقول الموصّل بيعطّل التيار قد إيه. لو الجهد ثابت والمقاومة زادت، التيار يقل. ده قانون أوم: V = IR، وده أكتر قانون بييجي في الامتحان.", example: "بطارية 12 فولت ومقاومة 4 أوم: التيار = 12 ÷ 4 = 3 أمبير.", questions: [Q("وحدة قياس المقاومة:", ["الأوم", "الفولت", "الأمبير", "الوات"], "R = V/I يعني فولت/أمبير = أوم."), Q("لو الجهد ثابت والمقاومة زادت، التيار:", ["يقل", "يزيد", "ثابت", "صفر"], "I = V/R: المقام كبر فالناتج صغر."), Q("12 فولت على 4 أوم، التيار:", ["3 A", "48 A", "8 A", "0.33 A"], "12 ÷ 4 = 3. الغلطة المشهورة إنك تضرب.")] };
const E = { left: "", right: "", rows: [], steps: [], everyday: "", pairs: [], cards: [] };
const stages: Record<string, Stage> = {
  t1: { ...base, visual: { ...E, kind: "analogy", title: "الكهربا زي المية في ماسورة", everyday: "ماسورة مية", pairs: [{ idea: "الجهد V", like: "ضغط المية" }, { idea: "التيار I", like: "كمية المية اللي بتعدّي" }, { idea: "المقاومة R", like: "ضيق الماسورة" }] } },
  t2: { ...base, visual: { ...E, kind: "compare", title: "التوالي ولا التوازي؟", left: "توالي", right: "توازي", rows: [{ aspect: "التيار", left: "واحد في الكل", right: "بيتقسم" }, { aspect: "الجهد", left: "بيتقسم", right: "واحد في الكل" }, { aspect: "المقاومة الكلية", left: "R1 + R2", right: "أقل من أصغر واحدة" }] } },
  t3: { ...base, visual: { ...E, kind: "steps", title: "إزاي تحل مسألة كيرشوف", steps: ["حدّد اتجاه التيار في كل فرع", "اكتب قانون النقطة: الداخل = الخارج", "اكتب قانون المسار المغلق لكل لوب", "حل المعادلات مع بعض"] } },
  t4: { ...base, visual: { ...E, kind: "poster", title: "أجهزة القياس", cards: [{ name: "الأميتر", note: "يقيس التيار، يتوصّل توالي", example: "مقاومته صغيرة جدًا" }, { name: "الفولتميتر", note: "يقيس الجهد، يتوصّل توازي", example: "مقاومته كبيرة جدًا" }, { name: "الأوميتر", note: "يقيس المقاومة", example: "فيه بطارية جوّاه" }] } },
};
export function StagesPreview() {
  const [item, setItem] = useState<SavedAnalysis>(() => ({
    result: { id: "dev", meta: { subject: "فيزياء", level: "thanaweya", track: "" }, topics: [T("t1", "قانون أوم", .9), T("t2", "التوصيل توالي وتوازي", .8), T("t3", "قانونا كيرشوف", .7), T("t4", "أجهزة القياس", .6)] },
    mastery: {},
    extras: { stages: Object.fromEntries(Object.entries(stages).map(([k, s], i) => [k, { stage: s, best: i === 0 ? 5 : null, last: null, at: "" }])) },
  }) as never);
  const [open, setOpen] = useState<string | null>(new URLSearchParams(location.hash.slice(1)).get("t"));
  return (
    <main className="screen wide" style={{ padding: 16 }}>
      <StagesStrip item={item} paid onOpen={setOpen} />
      <StagesTab key={open ?? ""} item={item} onChange={setItem} paid startId={open} />
    </main>
  );
}
