import type { SavedAnalysis } from "../lib/types";
import type { Tab } from "../screens/Result";

export const DEBRIEF_KEY = "tawaqqa.openDebrief";

/**
 * «خرجت من امتحان الأحياء؟» — in the 5 days after an exam, one tap to log the questions that came.
 * Those logs are the platform's real proof («✅ التوقعات اتحققت؟») and teach the next prediction.
 */
export function AfterExam({ items, onOpen }: { items: SavedAnalysis[]; onOpen: (id: string, tab?: Tab) => void }) {
  const now = Date.now();
  const item = items.find((x) => {
    const d = x.examDate || x.result.meta.examDate;
    if (!d || (x.extras?.recalledQuestions?.length ?? 0) > 0) return false;
    const at = new Date(`${d}T14:00:00`).getTime();
    return Number.isFinite(at) && now > at && now - at < 5 * 86_400_000;
  });
  if (!item) return null;
  return (
    <section className="card stack after-exam" dir="rtl">
      <b>🧾 خرجت من امتحان {item.result.meta.subject}؟</b>
      <small className="muted">قولنا الأسئلة اللي افتكرتها في دقيقة: هنقولك بصراحة كانت في التوقعات ولا لأ، وتوقعات اللي بعدك هتبقى أدق.</small>
      <button className="btn primary" onClick={() => { try { sessionStorage.setItem(DEBRIEF_KEY, item.result.id); } catch { /* private mode */ } onOpen(item.result.id, "map"); }}>سجّل الأسئلة اللي جت</button>
    </section>
  );
}
