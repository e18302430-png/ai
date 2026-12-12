/** DEV-only: #preview=map&n=40&paid=0|1 — the graphic map with many long Arabic topic names. */
import { TopicMapArt } from "../ui/TopicMapArt";
import type { RankedTopic } from "../lib/types";

const NAMES = ["الكهربية التيارية وقانون أوم", "قانونا كيرشوف للتيار والجهد", "الحث الكهرومغناطيسي وقانون فاراداي", "المحولات الكهربية وكفاءتها",
  "التيار المتردد ودوائر RLC", "الفيزياء الحديثة: ازدواجية الموجة والجسيم", "الأشعة السينية وطيف الانبعاث الخطي", "الليزر وتطبيقاته في الطب والصناعة",
  "الإلكترونيات الحديثة وأشباه الموصلات", "البوابات المنطقية", "المجال المغناطيسي لملف دائري", "القوة المؤثرة على سلك يمر به تيار"];

export function MapPreview({ n, paid }: { n: number; paid: boolean }) {
  const topics = Array.from({ length: n }, (_, i) => {
    const p = Math.max(0.05, 0.95 - i * (0.9 / n));
    return { id: `t${i}`, name: NAMES[i % NAMES.length] + (i >= NAMES.length ? ` (${Math.floor(i / NAMES.length) + 1})` : ""), probability: p,
      tier: p >= 0.7 ? "very_likely" : p >= 0.45 ? "likely" : p >= 0.2 ? "possible" : "unlikely" } as RankedTopic;
  });
  const mastery: Record<string, number> = { t0: 2, t1: 1, t4: 2 };
  return (
    <main className="screen wide" style={{ padding: 16 }}>
      <TopicMapArt subject="فيزياء" topics={topics} mastery={mastery} locked={(id) => !paid && Number(id.slice(1)) >= 3} onPick={() => {}} />
    </main>
  );
}
