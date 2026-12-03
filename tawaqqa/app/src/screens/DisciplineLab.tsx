import { useState } from "react";
import { useT } from "../ui/context";
import type { StudyDraft } from "./TutorStart";

type LocalText = [ar: string, en: string];
const fields = [
  { id: "computing", label: ["هندسة وحاسبات", "Engineering & computing"], topic: ["الخوارزميات", "Algorithms"], lesson: ["البحث الثنائي", "Binary search"] },
  { id: "business", label: ["تجارة وإدارة", "Business & management"], topic: ["محاسبة إدارية", "Managerial accounting"], lesson: ["نقطة التعادل", "Break-even point"] },
  { id: "science", label: ["علوم وصحة", "Science & health"], topic: ["منهجية البحث", "Research methods"], lesson: ["المتغيرات في التجربة", "Variables in experiments"] },
  { id: "evidence", label: ["حقوق وإنسانيات", "Law & humanities"], topic: ["التفكير النقدي", "Critical thinking"], lesson: ["الاستدلال من النص", "Text-based reasoning"] },
  { id: "language", label: ["آداب ولغات", "Arts & languages"], topic: ["اللغة العربية", "Arabic language"], lesson: ["قرائن المعنى", "Context clues"] },
] as const;

type Scenario = { title: LocalText; brief: LocalText; prompt: LocalText; options: { label: LocalText; feedback: LocalText; correct?: boolean }[] };
const scenarios = {
  science: {
    title: ["اختبر الفرضية بتجربة عادلة", "Design a fair experiment"],
    brief: ["عايز تعرف هل ساعات الإضاءة بتأثّر على نمو نبات. عندك مجموعتين من نفس النوع.", "You’re testing whether hours of light affect plant growth. You have two groups of the same plant."],
    prompt: ["أنهي تصميم يساعدك تعزل أثر الإضاءة؟", "Which design isolates the effect of light?"],
    options: [
      { label: ["غيّر الإضاءة وكمية الميّه", "Change light and water"], feedback: ["لو النمو اتغير، مش هتعرف سببه الإضاءة ولا الميّه. جرّب تغيّر عامل واحد.", "If growth changes, either factor could be responsible. Try varying one factor."] },
      { label: ["غيّر الإضاءة وثبّت الميّه والتربة", "Vary light, keep water and soil fixed"], feedback: ["صح. لما باقي الظروف تفضل ثابتة، مقارنة النمو تساعدك تختبر أثر الإضاءة.", "Correct. Holding the other conditions constant lets you compare growth under different light exposure."], correct: true },
      { label: ["استخدم نوع نبات مختلف في كل مجموعة", "Use a different species in each group"], feedback: ["الأنواع ممكن تنمو بسرعات مختلفة أصلًا. استخدم نفس النوع في المجموعتين.", "Species can grow at different rates already. Keep the plant species the same."] },
    ],
  },
  evidence: {
    title: ["ابنِ قرارك على دليل", "Build a decision from evidence"],
    brief: ["في لائحة تدريبية خيالية، الحجز يتأكد بإيصال تسجيل. سارة عندها مسودة طلب فقط.", "In a fictional course policy, a seat is confirmed by a registration receipt. Sara only has a draft application."],
    prompt: ["إيه القرار اللي الأدلة الحالية تسمح بيه؟", "Which conclusion is supported by the evidence?"],
    options: [
      { label: ["الحجز اتأكد", "The seat is confirmed"], feedback: ["المسودة دليل على تجهيز الطلب، والإيصال هو دليل التأكيد المطلوب.", "A draft shows preparation. The policy requires a receipt to confirm the seat."] },
      { label: ["طلبها اترفض", "The application was rejected"], feedback: ["غياب الإيصال ما يثبتش الرفض. دور على دليل مباشر على حالة الطلب.", "The missing receipt does not prove rejection. Look for direct evidence of the application status."] },
      { label: ["التأكيد لسه غير ثابت", "Confirmation is still unverified"], feedback: ["صح. النص حدّد الإيصال كدليل، والمعلومات الحالية ما فيهاش الإيصال.", "Correct. The policy specifies a receipt as evidence, and none has been provided."], correct: true },
    ],
  },
  language: {
    title: ["افهم الكلمة من سياقها", "Read meaning from context"],
    brief: ["«كان الطريق موحشًا، حتى إن وقع خطواته كان الصوت الوحيد الذي يسمعه.»", "“The road was desolate. Even the sound of his own footsteps was all he could hear.”"],
    prompt: ["أنهي جزء في الجملة يساعدك تفهم معنى «موحش»؟", "Which part helps you infer what “desolate” means?"],
    options: [
      { label: ["كلمة «الطريق»", "The word “road”"], feedback: ["دي بتحدد المكان فقط. دور على التفصيلة اللي تبيّن طبيعة المكان.", "That names the place. Look for the detail that tells you what it was like."] },
      { label: ["خطواته هي الصوت الوحيد", "His steps were the only sound"], feedback: ["صح. غياب الأصوات التانية يدعم الإحساس بالعزلة والهدوء في الجملة.", "Correct. The absence of other sounds suggests isolation and quiet."], correct: true },
      { label: ["الجملة بتتكلم في الماضي", "The sentence is in the past tense"], feedback: ["زمن الفعل بيوضح إمتى حصل الموقف، ومعنى الكلمة بيتضح من تفاصيل المكان.", "Tense tells you when it happened. The description of the place gives the meaning." ] },
    ],
  },
} satisfies Record<string, Scenario>;

function Challenge({ scenario }: { scenario: Scenario }) {
  const { lang } = useT();
  const i = lang === "ar" ? 0 : 1;
  const [selected, setSelected] = useState<number | null>(null);
  const answer = selected === null ? null : scenario.options[selected];
  return <>
    <h3>{scenario.title[i]}</h3>
    <p>{scenario.brief[i]}</p>
    <b>{scenario.prompt[i]}</b>
    <div className="discipline-choice">
      {scenario.options.map((option, n) => <button key={n} type="button" className="btn" aria-pressed={selected === n}
        onClick={() => setSelected(n)}>{option.label[i]}</button>)}
    </div>
    <p className="discipline-feedback" data-outcome={answer?.correct ? "correct" : undefined} aria-live="polite">
      {answer?.feedback[i] ?? (i === 0 ? "اختار إجابة وشوف الدليل اللي يساندها." : "Choose an answer to see the evidence behind it.")}
    </p>
  </>;
}

const orderedNumbers = [3, 8, 12, 19, 24, 30, 37];
const target = 24;
function SearchBench() {
  const { lang } = useT();
  const tr = (ar: string, en: string) => lang === "ar" ? ar : en;
  const [range, setRange] = useState<[number, number]>([0, orderedNumbers.length - 1]);
  const [tried, setTried] = useState(0);
  const [found, setFound] = useState(false);
  const pivot = Math.floor((range[0] + range[1]) / 2);
  function probe(index: number) {
    setTried((n) => n + 1);
    const value = orderedNumbers[index];
    if (value === target) setFound(true);
    else setRange(value < target ? [index + 1, range[1]] : [range[0], index - 1]);
  }
  return <>
    <h3>{tr("ضيّق البحث مع كل اختيار", "Narrow the search with each choice")}</h3>
    <p>{tr("القائمة مترتّبة. عايز توصل للرقم ٢٤ بأقل عدد من المقارنات. ابدأ من النص وشوف أنهي أرقام تقدر تستبعدها.", "Find 24 in the sorted list. Start at the midpoint and see which numbers you can rule out.")}</p>
    <div className="discipline-numbers" dir="ltr" aria-label={tr("القائمة المرتبة", "Sorted list")}>
      {orderedNumbers.map((value, index) => <button className="btn" key={value} type="button"
        data-pivot={index === pivot && !found ? "true" : undefined}
        disabled={index < range[0] || index > range[1] || found}
        onClick={() => probe(index)}>{value}</button>)}
    </div>
    <p className="discipline-feedback" data-outcome={found ? "correct" : undefined} aria-live="polite">
      {found ? tr(`لقيت ٢٤ بعد ${tried} مقارنات. اختيار النص كل مرة بيستبعد حوالي نص اللي باقي.`, `Found 24 after ${tried} comparisons. The midpoint eliminates roughly half of the remaining values.`)
        : tr(`باقي ${range[1] - range[0] + 1} أرقام ممكنة · ${tried} مقارنات`, `${range[1] - range[0] + 1} candidates · ${tried} comparisons`)}
    </p>
    {tried > 0 && <button className="link-btn" type="button" onClick={() => { setRange([0, orderedNumbers.length - 1]); setFound(false); setTried(0); }}>{tr("جرّب من الأول", "Try again")}</button>}
  </>;
}

function BreakEvenBench() {
  const { lang } = useT();
  const tr = (ar: string, en: string) => lang === "ar" ? ar : en;
  const [units, setUnits] = useState(10);
  const format = new Intl.NumberFormat(lang === "ar" ? "ar-EG" : "en");
  const sales = 20 * units;
  const cost = 240 + 8 * units;
  const margin = sales - cost;
  return <>
    <h3>{tr("حرّك المبيعات وشوف نقطة التعادل", "Find the break-even point")}</h3>
    <p>{tr("مشروع افتراضي تكلفته الثابتة ٢٤٠ جنيه. بيبيع الوحدة بـ٢٠ جنيه وتكلفتها المتغيّرة ٨ جنيه.", "A fictional project has EGP 240 in fixed costs. Each unit sells for EGP 20 and costs EGP 8 to make.")}</p>
    <label className="discipline-slider" htmlFor="lab-unit-count">{tr("عدد الوحدات", "Units sold")} <output htmlFor="lab-unit-count">{format.format(units)}</output></label>
    <input type="range" id="lab-unit-count" min="0" max="40" step="1" value={units} onChange={(event) => setUnits(Number(event.target.value))} />
    <div className="discipline-verdict" aria-live="polite">
      <div>{tr("الإيراد", "Revenue")} <b>{format.format(sales)}</b></div>
      <div>{tr("التكلفة", "Cost")} <b>{format.format(cost)}</b></div>
      <div>{tr("الفرق", "Difference")} <b>{format.format(margin)}</b></div>
    </div>
    <p className="discipline-feedback" data-outcome={margin === 0 ? "correct" : undefined} aria-live="polite">
      {margin === 0 ? tr("وصلت للتعادل. كل وحدة بتغطي ١٢ جنيه من التكلفة الثابتة، فـ٢٠ وحدة بتغطيها كلها.", "Break-even reached. Each unit contributes EGP 12, so 20 units cover the fixed cost.")
        : margin < 0 ? tr("الإيراد أقل من التكلفة. زوّد الوحدات لحد ما الفرق يوصل لصفر.", "Revenue is below cost. Increase units until the difference reaches zero.")
          : tr("الإيراد أعلى من التكلفة. قلّل الوحدات عشان تلاقي نقطة الصفر.", "Revenue is above cost. Reduce units to find the zero point.")}
    </p>
  </>;
}

export function DisciplineLab({ onStudy }: { onStudy: (draft: StudyDraft) => void }) {
  const { lang } = useT();
  const ar = lang === "ar";
  const index = ar ? 0 : 1;
  const [selected, setSelected] = useState<(typeof fields)[number] | null>(null);
  return (
    <section className="discipline-lab" id="live-lesson" aria-labelledby="discipline-title">
      <div className="discipline-heading">
        <h2 id="discipline-title">{ar ? "جرّب طريقة مذاكرة من مجالك" : "Try a study activity in your field"}</h2>
        <p>{ar ? "اختار مجال وشوف تجربة تعليمية قصيرة من غير تسجيل." : "Choose a field to try a short activity without signing in."}</p>
      </div>
      <div className="discipline-grid" role="group" aria-label={ar ? "اختار المجال" : "Choose a field"}>
        {fields.map((item) => <button key={item.id} type="button" className="discipline-field"
          aria-pressed={selected?.id === item.id} aria-controls="discipline-workspace" onClick={() => setSelected(item)}>
          <b>{item.label[index]}</b><span>{item.lesson[index]}</span>
        </button>)}
      </div>
      <div id="discipline-workspace">
        {selected && <div className="discipline-workspace" key={selected.id}>
          {selected.id === "computing" ? <SearchBench /> : selected.id === "business" ? <BreakEvenBench /> : <Challenge scenario={scenarios[selected.id]} />}
          <button className="btn primary" type="button" onClick={() => onStudy({ subject: selected.topic[index], lesson: selected.lesson[index] })}>
            {ar ? "كمّل نفس الفكرة مع مساعد توقّع" : "Continue this topic with Tawaqqa’s tutor"}
          </button>
        </div>}
      </div>
    </section>
  );
}
