import { useEffect, useState } from "react";
import "./demo-sample.css";

export type DemoStage = "school" | "azhar" | "uni";

type Topic = { name: string; pct: number; why: string };
type Sample = { subject: string; files: string; topics: Topic[]; q: { text: string; options: string[]; correct: number; explain: string }; plan: string[] };

/** Illustrative examples (made up for the demo, not a real exam): what the student gets after uploading. */
const SAMPLES: Record<DemoStage, Sample> = {
  school: {
    subject: "فيزياء — تالتة ثانوي",
    files: "الكتاب + امتحانات 2022 لـ 2025",
    topics: [
      { name: "الحث الكهرومغناطيسي", pct: 92, why: "جه في 4 امتحانات من 4، وعليه أسئلة مسائل كل سنة" },
      { name: "قانون أوم والمقاومة النوعية", pct: 88, why: "أساس نص مسائل الباب الأول" },
      { name: "التأثير المغناطيسي للتيار", pct: 74, why: "جه 3 مرات، وآخرها السنة اللي فاتت" },
      { name: "دوائر التيار المتردد", pct: 61, why: "سؤال واحد ثابت تقريبًا كل سنة" },
      { name: "الليزر", pct: 28, why: "جه مرة واحدة بس في 4 سنين" },
    ],
    q: { text: "ملف عدد لفاته 100 لفة، تغيّر الفيض خلاله بمعدل 0.02 Wb/s. القوة الدافعة المستحثة تساوي:", options: ["0.2 V", "2 V", "20 V", "200 V"], correct: 1, explain: "emf = N × ΔΦ/Δt = 100 × 0.02 = 2 V" },
    plan: ["النهارده: الحث الكهرومغناطيسي (45 دقيقة + 10 أسئلة)", "بكرة: قانون أوم + مراجعة أخطاءك", "بعده: التأثير المغناطيسي + امتحان قصير"],
  },
  azhar: {
    subject: "فقه — تالتة ثانوي أزهري",
    files: "الكتاب المقرر + امتحانات 4 سنين",
    topics: [
      { name: "أحكام البيوع", pct: 90, why: "سؤال أساسي في كل امتحان من الأربعة" },
      { name: "الربا وأنواعه", pct: 81, why: "جه 3 مرات، ومعاه تعريفات ثابتة" },
      { name: "الإجارة", pct: 67, why: "جه مرتين وعليه تركيز في الشرح" },
      { name: "الشركة", pct: 49, why: "جزء صغير بيتسأل كل كام سنة" },
      { name: "الوكالة", pct: 31, why: "جه مرة واحدة بس" },
    ],
    q: { text: "بيع الشيء قبل قبضه في المنقولات حكمه عند الجمهور:", options: ["جائز مطلقًا", "غير صحيح", "مكروه فقط", "جائز بشرط الإشهاد"], correct: 1, explain: "الجمهور على عدم صحة بيع المنقول قبل قبضه للنهي الوارد في الحديث." },
    plan: ["النهارده: أحكام البيوع (التعريفات + الشروط)", "بكرة: الربا وأنواعه + 10 أسئلة", "بعده: الإجارة + مراجعة سريعة"],
  },
  uni: {
    subject: "مبادئ المحاسبة — أولى تجارة",
    files: "6 محاضرات + امتحانات 3 سنين",
    topics: [
      { name: "قيود اليومية والترحيل", pct: 94, why: "عليه مسألة كبيرة في كل امتحان" },
      { name: "ميزان المراجعة", pct: 85, why: "الدكتور قال «مهم» في محاضرتين" },
      { name: "الإهلاك (القسط الثابت)", pct: 72, why: "جه مرتين من 3، ومسائله متكررة" },
      { name: "التسويات الجردية", pct: 58, why: "جزء من المسألة الكبيرة أحيانًا" },
      { name: "تاريخ المحاسبة", pct: 18, why: "مش متسأل خالص في آخر 3 سنين" },
    ],
    q: { text: "أصل تكلفته 50,000 وعمره 5 سنين وقيمته كخردة صفر. قسط الإهلاك السنوي بطريقة القسط الثابت:", options: ["5,000", "10,000", "12,500", "25,000"], correct: 1, explain: "القسط = (التكلفة − الخردة) ÷ العمر = 50,000 ÷ 5 = 10,000" },
    plan: ["النهارده: قيود اليومية (30 دقيقة + 3 مسائل)", "بكرة: ميزان المراجعة", "بعده: الإهلاك + امتحان تجريبي قصير"],
  },
};

/** «شوف مثال جاهز»: a 30-second look at a finished result, before uploading anything. Read-only, saves nothing. */
export function DemoSample({ stage, onClose, onStart }: { stage: DemoStage; onClose: () => void; onStart: () => void }) {
  const [s, setS] = useState<DemoStage>(stage);
  const [pick, setPick] = useState<number | null>(null);
  const d = SAMPLES[s];
  useEffect(() => setPick(null), [s]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="dm-back" onClick={onClose}>
      <div className="dm-sheet" role="dialog" aria-modal="true" aria-label="مثال جاهز" dir="rtl" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="dm-x" onClick={onClose} aria-label="اقفل">×</button>
        <span className="dm-tag">👀 مثال توضيحي — ده شكل اللي هتاخده بعد ما ترفع ملفاتك</span>
        <div className="dm-stage" role="tablist">
          {(["school", "azhar", "uni"] as const).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={s === k} className={s === k ? "on" : ""} onClick={() => setS(k)}>
              {k === "school" ? "ثانوي" : k === "azhar" ? "أزهري" : "جامعة"}
            </button>
          ))}
        </div>
        <h2>{d.subject}</h2>
        <p className="dm-files">📂 اترفع: {d.files}</p>

        <h3>① أهم المواضيع المتوقعة</h3>
        <ol className="dm-topics">
          {d.topics.map((t) => (
            <li key={t.name}>
              <div className="dm-row"><b>{t.name}</b><span dir="ltr">{t.pct}%</span></div>
              <div className="dm-bar"><i style={{ width: `${t.pct}%` }} className={t.pct >= 70 ? "hi" : t.pct >= 45 ? "mid" : "lo"} /></div>
              <small>{t.why}</small>
            </li>
          ))}
        </ol>

        <h3>② جرّب سؤال زي اللي هتتدرب عليه</h3>
        <div className="dm-q">
          <p>{d.q.text}</p>
          <div className="dm-opts">
            {d.q.options.map((o, i) => {
              const state = pick === null ? "" : i === d.q.correct ? "ok" : i === pick ? "bad" : "dim";
              return <button key={o} type="button" className={state} disabled={pick !== null} onClick={() => setPick(i)}><em>{"أبجد"[i]}</em> <span dir="ltr">{o}</span></button>;
            })}
          </div>
          {pick !== null && <p className={`dm-explain ${pick === d.q.correct ? "ok" : "bad"}`}>{pick === d.q.correct ? "✓ صح! " : "✗ مش دي. "}{d.q.explain}</p>}
        </div>

        <h3>③ خطتك لحد الامتحان</h3>
        <ul className="dm-plan">{d.plan.map((p) => <li key={p}>{p}</li>)}</ul>

        <p className="dm-note">الأرقام دي مثال. النسب الحقيقية بتتحسب من ملفاتك وامتحاناتك القديمة إنت، وهي احتمالات مش ضمانات.</p>
        <button type="button" className="btn primary block dm-cta" onClick={onStart}>اعمل ده على مادتك إنت — ببلاش ←</button>
      </div>
    </div>
  );
}
